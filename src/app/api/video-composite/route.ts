import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { writeFile, mkdir, unlink, readFile, stat } from "fs/promises";
import { join } from "path";
import { v4 as uuidv4 } from "uuid";
import { existsSync } from "fs";
import { createHmac } from "crypto";
import os from "os";
import { spawn } from "child_process";
import ffmpegStaticPath from "ffmpeg-static";
import { put } from "@vercel/blob";

export const maxDuration = 60;

// Allowed video MIME types
const ALLOWED_VIDEO_TYPES: Record<string, string> = {
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
};

const MAX_VIDEO_BYTES = 3_500_000; // 3.5 MB decimal (safe under Vercel's 4.5 MB limit with overlay + multipart overhead)
const MAX_OVERLAY_BYTES = 700_000; // 700 KB max PNG overlay
const MAX_TOTAL_PAYLOAD_BYTES = 4_200_000; // 4.2 MB combined ceiling leaving ~300 KB multipart headroom below 4.5 MB

function getBlobToken(): string | undefined {
  return process.env.NITIN_PUBLIC_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN;
}

function resolveFfmpegPath(): string | null {
  if (ffmpegStaticPath && existsSync(ffmpegStaticPath)) {
    return ffmpegStaticPath;
  }

  const ffmpegBinary = os.platform() === "win32" ? "ffmpeg.exe" : "ffmpeg";
  const fallbackPath = join(process.cwd(), "node_modules", "ffmpeg-static", ffmpegBinary);
  if (existsSync(fallbackPath)) {
    return fallbackPath;
  }

  return null;
}

// Helper to generate a secure cleanup token matching DELETE /api/upload
function generateDeleteToken(filename: string, userId: string): string {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) {
    throw new Error("Server authentication secret is not configured.");
  }

  return createHmac("sha256", secret)
    .update(`${filename}:${userId}`)
    .digest("hex");
}

async function safeUnlink(filePath: string | null) {
  if (!filePath) return;
  try {
    if (existsSync(filePath)) {
      await unlink(filePath);
    }
  } catch {
    console.error("[Cleanup Error /api/video-composite] Failed to remove temporary file.");
  }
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

    if (!process.env.NEXTAUTH_SECRET) {
      return NextResponse.json(
        { success: false, error: "Server configuration error." },
        { status: 500 }
      );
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
    const mimeType = uploadedFile.type.split(";")[0].trim().toLowerCase();

    if (!ALLOWED_VIDEO_TYPES[mimeType]) {
      return NextResponse.json(
        { success: false, error: "Unsupported video type. Use MP4, MOV, or WebM." },
        { status: 422 }
      );
    }

    if (uploadedFile.size === 0 || uploadedFile.size > MAX_VIDEO_BYTES) {
      return NextResponse.json(
        { success: false, error: "Video must be 3.5 MB or smaller for story editing." },
        { status: 422 }
      );
    }

    const metadataStr = data.get("metadata");
    const metadata = { objectFit: "cover", backgroundColor: "#000000", hasEdits: false };
    if (typeof metadataStr === "string" && metadataStr) {
      try {
        const parsed: unknown = JSON.parse(metadataStr);
        if (parsed && typeof parsed === "object") {
          const m = parsed as Record<string, unknown>;
          if (m.objectFit !== undefined) metadata.objectFit = String(m.objectFit);
          if (m.backgroundColor !== undefined) metadata.backgroundColor = String(m.backgroundColor);
          if (m.hasEdits !== undefined) metadata.hasEdits = Boolean(m.hasEdits);
        }
      } catch {
        return NextResponse.json({ success: false, error: "Invalid metadata format" }, { status: 400 });
      }
    }

    // Overlay Validation
    const hasEdits = metadata.hasEdits;
    let uploadedOverlay: File | null = null;

    if (hasEdits) {
      const overlayFile = data.get("overlay");
      if (!overlayFile || typeof overlayFile === "string") {
        return NextResponse.json({ success: false, error: "No overlay provided" }, { status: 400 });
      }

      uploadedOverlay = overlayFile as File;
      const overlayMime = uploadedOverlay.type.split(";")[0].trim().toLowerCase();
      if (overlayMime !== "image/png") {
        return NextResponse.json({ success: false, error: "Overlay must be a PNG image" }, { status: 422 });
      }

      if (uploadedOverlay.size === 0 || uploadedOverlay.size > MAX_OVERLAY_BYTES) {
        return NextResponse.json(
          { success: false, error: "Overlay is invalid or too large (Max 700 KB)" },
          { status: 422 }
        );
      }
    }

    if (uploadedFile.size + (uploadedOverlay?.size ?? 0) > MAX_TOTAL_PAYLOAD_BYTES) {
      return NextResponse.json(
        { success: false, error: "Combined video and overlay payload exceeds 4.2 MB limit." },
        { status: 422 }
      );
    }

    // Strict Security Validation: ObjectFit
    if (metadata.objectFit !== "cover" && metadata.objectFit !== "contain") {
      return NextResponse.json({ success: false, error: "Invalid objectFit parameter" }, { status: 400 });
    }

    // Strict Security Validation: BackgroundColor (prevents FFmpeg filter injection)
    if (!/^#[0-9A-Fa-f]{6}$/.test(metadata.backgroundColor)) {
      return NextResponse.json({ success: false, error: "Invalid backgroundColor parameter" }, { status: 400 });
    }

    // 3. Preflight check for FFmpeg binary
    const ffmpegPath = resolveFfmpegPath();
    if (!ffmpegPath) {
      console.error("[POST /api/video-composite] FFmpeg binary not found.");
      return NextResponse.json(
        { success: false, error: "Video processing is currently unavailable on the server." },
        { status: 503 }
      );
    }

    // 4. Temporary File Strategy using writable OS temp dir (/tmp on Vercel)
    const ext = ALLOWED_VIDEO_TYPES[mimeType];
    const tempDir = join(os.tmpdir(), "nitin-video-composite");
    if (!existsSync(tempDir)) {
      await mkdir(tempDir, { recursive: true });
    }

    tempInputPath = join(tempDir, `${uuidv4()}_in.${ext}`);
    tempOutputPath = join(tempDir, `${uuidv4()}_out.mp4`);
    if (hasEdits && uploadedOverlay) {
      tempOverlayPath = join(tempDir, `${uuidv4()}_overlay.png`);
    }

    const videoBytes = await uploadedFile.arrayBuffer();
    await writeFile(tempInputPath, Buffer.from(videoBytes));

    if (hasEdits && uploadedOverlay && tempOverlayPath) {
      const overlayBytes = await uploadedOverlay.arrayBuffer();
      await writeFile(tempOverlayPath, Buffer.from(overlayBytes));
    }

    // 5. FFmpeg Execution (argument array only — no shell interpolation)
    const isCover = metadata.objectFit !== "contain";
    const padColor = metadata.backgroundColor;

    const videoFilter = isCover
      ? `[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920[vbase]`
      : `[0:v]scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:-1:-1:color=${padColor}[vbase]`;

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
      "-ar", "44100",
    ];

    const ffmpegArgs =
      hasEdits && tempOverlayPath
        ? [
            "-y",
            "-i", tempInputPath,
            "-i", tempOverlayPath,
            "-filter_complex", `${videoFilter};[vbase][1:v]overlay=0:0[vout]`,
            "-map", "[vout]",
            "-map", "0:a?",
            ...webSafeArgs,
            tempOutputPath,
          ]
        : [
            "-y",
            "-i", tempInputPath,
            "-vf", videoFilter.replace("[0:v]", "").replace("[vbase]", ""),
            "-map", "0:v",
            "-map", "0:a?",
            ...webSafeArgs,
            tempOutputPath,
          ];

    await new Promise<void>((resolve, reject) => {
      const proc = spawn(ffmpegPath, ffmpegArgs);

      proc.on("error", () => {
        reject(new Error("FFmpeg failed to start"));
      });

      proc.stderr.on("data", () => {
        // Drain stderr so child process pipe never blocks
      });

      proc.on("close", (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`FFmpeg exited with code ${code ?? "unknown"}`));
        }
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

    // 7. Persist final MP4 to Vercel Blob (production) or local public/uploads (dev only without Blob token)
    const finalFilename = `${uuidv4()}.mp4`;
    const outputBuffer = await readFile(tempOutputPath);
    const blobToken = getBlobToken();
    let url: string;

    if (blobToken) {
      const blob = await put(finalFilename, outputBuffer, {
        access: "public",
        addRandomSuffix: false,
        contentType: "video/mp4",
        token: blobToken,
      });
      url = blob.url;
    } else {
      const finalDir = join(process.cwd(), "public", "uploads");
      if (!existsSync(finalDir)) {
        await mkdir(finalDir, { recursive: true });
      }
      await writeFile(join(finalDir, finalFilename), outputBuffer);
      url = `/uploads/${finalFilename}`;
    }

    // 8. Return controlled response with deleteToken matching /api/upload contract
    const deleteToken = generateDeleteToken(finalFilename, session.user.id);

    return NextResponse.json({
      success: true,
      url,
      type: "VIDEO",
      deleteToken,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[POST /api/video-composite] Error:", message);
    return NextResponse.json(
      { success: false, error: "Unable to process this video. Please try again." },
      { status: 500 }
    );
  } finally {
    // 9. Strict Temp Cleanup in /tmp
    await safeUnlink(tempInputPath);
    await safeUnlink(tempOverlayPath);
    await safeUnlink(tempOutputPath);
  }
}
