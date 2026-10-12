import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { writeFile, mkdir, unlink, rename, stat } from "fs/promises";
import { join } from "path";
import { v4 as uuidv4 } from "uuid";
import { existsSync } from "fs";
import { createHmac } from "crypto";
import os from "os";

// Fix Webpack/Next.js breaking ffmpeg-static path on Windows
const ffmpegBinary = os.platform() === "win32" ? "ffmpeg.exe" : "ffmpeg";
const ffmpegPath = join(process.cwd(), "node_modules", "ffmpeg-static", ffmpegBinary);

import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

// Allowed video MIME types
const ALLOWED_VIDEO_TYPES: Record<string, string> = {
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
};

const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB

// Helper to generate a secure cleanup token (must match logic in upload/route.ts)
function generateDeleteToken(filename: string, userId: string) {
  const secret = process.env.NEXTAUTH_SECRET || "default_fallback_secret_for_cleanup";
  return createHmac("sha256", secret)
    .update(`${filename}:${userId}`)
    .digest("hex");
}

export async function POST(req: Request) {
  let tempInputPath: string | null = null;
  let tempOutputPath: string | null = null;
  let tempOverlayPath: string | null = null;

  try {
    // 1. Authentication
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    // 2. Input Validation
    const data = await req.formData().catch(() => null);
    if (!data) {
      return NextResponse.json({ success: false, error: "Invalid form data" }, { status: 400 });
    }

    const file = data.get("video");
    if (!file || typeof file === "string") {
      return NextResponse.json({ success: false, error: "No valid video uploaded" }, { status: 400 });
    }

    const uploadedFile = file as File;
    const mimeType = uploadedFile.type;

    if (!ALLOWED_VIDEO_TYPES[mimeType]) {
      return NextResponse.json(
        { success: false, error: "Unsupported video type. Use MP4, MOV, or WebM." },
        { status: 422 }
      );
    }

    if (uploadedFile.size > MAX_VIDEO_BYTES) {
      return NextResponse.json(
        { success: false, error: `Video is too large. Maximum size is ${MAX_VIDEO_BYTES / (1024 * 1024)}MB.` },
        { status: 422 }
      );
    }

    let metadataStr = data.get("metadata") as string;
    let metadata: any = { objectFit: "cover", backgroundColor: "#000000", hasEdits: false };
    if (metadataStr) {
      try {
        const parsed = JSON.parse(metadataStr);
        if (parsed.objectFit) metadata.objectFit = String(parsed.objectFit);
        if (parsed.backgroundColor) metadata.backgroundColor = String(parsed.backgroundColor);
        if (parsed.hasEdits) metadata.hasEdits = Boolean(parsed.hasEdits);
      } catch (e) {
        console.warn("Invalid metadata JSON", e);
      }
    }

    // Phase 5B.3.2 Overlay Validation
    const hasEdits = !!metadata.hasEdits;
    let uploadedOverlay: File | null = null;
    
    if (hasEdits) {
      const overlayFile = data.get("overlay");
      if (!overlayFile || typeof overlayFile === "string") {
        return NextResponse.json({ success: false, error: "No overlay provided" }, { status: 400 });
      }
      
      uploadedOverlay = overlayFile as File;
      if (uploadedOverlay.type !== "image/png") {
        return NextResponse.json({ success: false, error: "Overlay must be a PNG image" }, { status: 422 });
      }
      
      const MAX_OVERLAY_BYTES = 10 * 1024 * 1024; // 10 MB
      if (uploadedOverlay.size > MAX_OVERLAY_BYTES || uploadedOverlay.size === 0) {
        return NextResponse.json({ success: false, error: "Overlay is invalid or too large (Max 10MB)" }, { status: 422 });
      }
    }

    // Strict Security Validation: ObjectFit
    if (metadata.objectFit !== "cover" && metadata.objectFit !== "contain") {
      return NextResponse.json({ success: false, error: "Invalid objectFit parameter" }, { status: 400 });
    }

    // Strict Security Validation: BackgroundColor (prevents FFmpeg filter injection)
    // Must exactly match a 6-character hex code, e.g., #000000
    if (!/^#[0-9A-Fa-f]{6}$/.test(metadata.backgroundColor)) {
      return NextResponse.json({ success: false, error: "Invalid backgroundColor parameter" }, { status: 400 });
    }

    // 3. Preflight check for FFmpeg
    if (!ffmpegPath) {
      return NextResponse.json({ success: false, error: "Video processing is currently unavailable on the server." }, { status: 503 });
    }

    // 4. Temporary File Strategy
    const ext = ALLOWED_VIDEO_TYPES[mimeType];
    const tempDir = join(process.cwd(), "public", "uploads", "temp");
    
    if (!existsSync(tempDir)) {
      await mkdir(tempDir, { recursive: true });
    }

    // Generate unique unguessable temp names server-side
    const inFilename = `${uuidv4()}_in.${ext}`;
    const overlayFilename = `${uuidv4()}_overlay.png`;
    const outFilename = `${uuidv4()}_out.mp4`;
    
    tempInputPath = join(tempDir, inFilename);
    tempOverlayPath = join(tempDir, overlayFilename);
    tempOutputPath = join(tempDir, outFilename);

    // Save uploaded files to temp paths
    const videoBytes = await uploadedFile.arrayBuffer();
    await writeFile(tempInputPath, Buffer.from(videoBytes));

    if (hasEdits && uploadedOverlay) {
      const overlayBytes = await uploadedOverlay.arrayBuffer();
      await writeFile(tempOverlayPath, Buffer.from(overlayBytes));
    }

    // 5. FFmpeg Execution (Phase 5B.3.2: Compositing)
    // We use child_process.execFile array arguments to strictly prevent command injection.
    const isCover = metadata.objectFit !== "contain";
    const padColor = metadata.backgroundColor || "#000000";
    
    // Scale and crop/pad video to standard Story size (1080x1920)
    const videoFilter = isCover 
      ? `[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920[vbase]`
      : `[0:v]scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:-1:-1:color=${padColor}[vbase]`;

    let ffmpegArgs: string[] = [];

    // Web-safe baseline parameters
    const webSafeArgs = [
      "-c:v", "libx264",
      "-profile:v", "high",
      "-level", "4.0",
      "-pix_fmt", "yuv420p",
      "-preset", "veryfast",
      "-crf", "28",
      "-movflags", "+faststart",
      "-c:a", "aac",
      "-b:a", "128k",
      "-ar", "44100"
    ];

    if (hasEdits) {
      // Overlay is already scaled 1080x1920 by the client
      const filterComplex = `${videoFilter};[vbase][1:v]overlay=0:0[vout]`;

      ffmpegArgs = [
        "-y",
        "-i", tempInputPath,
        "-i", tempOverlayPath,
        "-filter_complex", filterComplex,
        "-map", "[vout]",
        "-map", "0:a?",
        ...webSafeArgs,
        tempOutputPath
      ];
    } else {
      // Just scale and encode without overlay
      ffmpegArgs = [
        "-y",
        "-i", tempInputPath,
        "-vf", videoFilter.replace('[0:v]', '').replace('[vbase]', ''),
        "-map", "0:v",     // FIX: explicitly map the video stream (input 0)
        "-map", "0:a?",    // map audio if it exists
        ...webSafeArgs,
        tempOutputPath
      ];
    }

    // Spawn FFmpeg as a stream instead of buffering all stdout/stderr
    await new Promise<void>((resolve, reject) => {
      import("child_process").then(({ spawn }) => {
        const proc = spawn(ffmpegPath as string, ffmpegArgs);
        
        proc.on("error", (err) => reject(err));

        let stderrLog = "";
        proc.stderr.on("data", (data) => {
          // Keep the last 2000 chars of stderr for debugging if it fails
          stderrLog += data.toString();
          if (stderrLog.length > 2000) {
            stderrLog = stderrLog.substring(stderrLog.length - 2000);
          }
        });

        proc.on("close", (code) => {
          if (code === 0) {
            resolve();
          } else {
            const err = new Error(`FFmpeg exited with code ${code}`);
            (err as any).stderr = stderrLog;
            reject(err);
          }
        });

        proc.on("error", (err) => {
          reject(err);
        });
      });
    });

    // 6. Output Validation
    if (!existsSync(tempOutputPath)) {
      throw new Error("Processing completed but output file is missing");
    }
    
    const outputStats = await stat(tempOutputPath);
    if (outputStats.size === 0) {
      throw new Error("Processing completed but output file is empty (0 bytes)");
    }

    // 7. Move to final destination
    const finalFilename = `${uuidv4()}.mp4`;
    const finalDir = join(process.cwd(), "public", "uploads");
    const finalPath = join(finalDir, finalFilename);
    
    await rename(tempOutputPath, finalPath);
    
    // Output file successfully moved, prevent finally block from deleting it by clearing the ref
    tempOutputPath = null;

    // 8. Return controlled response
    const url = `/uploads/${finalFilename}`;
    const deleteToken = generateDeleteToken(finalFilename, session.user.id);

    return NextResponse.json({ 
      success: true, 
      url, 
      type: "VIDEO", 
      deleteToken 
    });

  } catch (error: any) {
    console.error("[POST /api/video-composite] Error Message:", error?.message || "Unknown error");
    if (error?.stderr) {
      console.error("[POST /api/video-composite] FFmpeg STDERR:", error.stderr);
    }
    return NextResponse.json({ success: false, error: "Unable to process this video. Please try again." }, { status: 500 });
  } finally {
    // 9. Strict Cleanup Strategy
    try {
      if (tempInputPath && existsSync(tempInputPath)) await unlink(tempInputPath);
      if (tempOverlayPath && existsSync(tempOverlayPath)) await unlink(tempOverlayPath);
      if (tempOutputPath && existsSync(tempOutputPath)) await unlink(tempOutputPath);
    } catch (cleanupErr) {
      console.error("[Cleanup Error /api/video-composite]", cleanupErr);
    }
  }
}
