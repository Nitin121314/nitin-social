import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { writeFile, mkdir } from "fs/promises";
import { join } from "path";
import { v4 as uuidv4 } from "uuid";
import { existsSync } from "fs";
import { createHmac, timingSafeEqual } from "crypto";
import { put, del } from "@vercel/blob";

// Allowed MIME types and their extensions
const ALLOWED_MIME_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
  "audio/webm": "webm",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/aac": "aac",
  "audio/flac": "flac",
  "audio/x-m4a": "m4a"
};

const MAX_UPLOAD_BYTES = 4.5 * 1024 * 1024; // 4.5 MB (Vercel Serverless Function payload limit)
const MAX_IMAGE_BYTES = MAX_UPLOAD_BYTES;
const MAX_VIDEO_BYTES = MAX_UPLOAD_BYTES;

// Helper to generate a secure cleanup token bound to the filename and user
function generateDeleteToken(filename: string, userId: string) {
  const secret = process.env.NEXTAUTH_SECRET || "default_fallback_secret_for_cleanup";
  return createHmac("sha256", secret)
    .update(`${filename}:${userId}`)
    .digest("hex");
}

// Helper to resolve the public Vercel Blob token at runtime
function getBlobToken() {
  return process.env.NITIN_PUBLIC_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN;
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const data = await req.formData().catch(() => null);
    if (!data) {
      return NextResponse.json({ success: false, error: "Invalid form data" }, { status: 400 });
    }

    const file = data.get("file");

    if (!file || typeof file === "string") {
      return NextResponse.json({ success: false, error: "No valid file uploaded" }, { status: 400 });
    }

    // Type assertion after confirming it's not a string
    const uploadedFile = file as File;
    const rawMimeType = uploadedFile.type;
    const mimeType = rawMimeType.split(';')[0].trim().toLowerCase();

    console.log("[DEBUG] Received upload file type:", rawMimeType, "Normalized:", mimeType, "Size:", uploadedFile.size);

    if (!ALLOWED_MIME_TYPES[mimeType]) {
      return NextResponse.json(
        { success: false, error: "Unsupported file type. Use JPEG, PNG, WebP, GIF, AVIF, MP4, MOV, WebM, or Audio." },
        { status: 422 }
      );
    }

    const ext = ALLOWED_MIME_TYPES[mimeType];
    const isVideo = mimeType.startsWith("video/");
    const isAudio = mimeType.startsWith("audio/");
    const maxSize = isVideo || isAudio ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;

    if (uploadedFile.size > maxSize) {
      return NextResponse.json(
        { success: false, error: `File is too large. Maximum size is ${(maxSize / (1024 * 1024)).toFixed(1)}MB.` },
        { status: 422 }
      );
    }

    // Path-traversal-safe UUID filename
    const filename = `${uuidv4()}.${ext}`;
    const blobToken = getBlobToken();
    let url: string;

    if (blobToken) {
      // Production: Upload to Vercel Blob persistent cloud storage
      const blob = await put(filename, uploadedFile, {
        access: "public",
        addRandomSuffix: false,
        token: blobToken,
      });
      url = blob.url;
    } else {
      // Local development fallback: Save to local public/uploads directory
      const bytes = await uploadedFile.arrayBuffer();
      const buffer = Buffer.from(bytes);
      const uploadsDir = join(process.cwd(), "public", "uploads");
      
      if (!existsSync(uploadsDir)) {
        await mkdir(uploadsDir, { recursive: true });
      }

      const path = join(uploadsDir, filename);
      await writeFile(path, buffer);
      url = `/uploads/${filename}`;
    }

    const returnType = isVideo ? "VIDEO" : isAudio ? "AUDIO" : "IMAGE";
    const deleteToken = generateDeleteToken(filename, session.user.id);

    return NextResponse.json({ success: true, url, type: returnType, deleteToken });
  } catch (error) {
    console.error("[POST /api/upload]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { url, deleteToken } = await req.json();
    if (!url || typeof url !== "string") {
      return NextResponse.json({ success: false, error: "Invalid URL" }, { status: 400 });
    }

    if (!deleteToken || typeof deleteToken !== "string") {
      return NextResponse.json({ success: false, error: "Missing delete token" }, { status: 403 });
    }

    // Handle Vercel Blob deletion
    if (url.includes("blob.vercel-storage.com")) {
      const filename = url.split("/").pop() || "";
      const expectedToken = generateDeleteToken(filename, session.user.id);
      const expectedBuffer = Buffer.from(expectedToken);
      const providedBuffer = Buffer.from(deleteToken);

      if (expectedBuffer.length !== providedBuffer.length || !timingSafeEqual(expectedBuffer, providedBuffer)) {
        return NextResponse.json({ success: false, error: "Unauthorized deletion attempt" }, { status: 403 });
      }

      const blobToken = getBlobToken();
      await del(url, { token: blobToken });
      return NextResponse.json({ success: true });
    }

    // Handle Local filesystem deletion
    if (!url.startsWith("/uploads/")) {
      return NextResponse.json({ success: false, error: "Invalid URL" }, { status: 400 });
    }

    // Path traversal check
    const filename = url.replace("/uploads/", "");
    if (filename.includes("/") || filename.includes("..")) {
      return NextResponse.json({ success: false, error: "Invalid filename" }, { status: 400 });
    }

    // Verify token
    const expectedToken = generateDeleteToken(filename, session.user.id);
    const expectedBuffer = Buffer.from(expectedToken);
    const providedBuffer = Buffer.from(deleteToken);

    if (expectedBuffer.length !== providedBuffer.length || !timingSafeEqual(expectedBuffer, providedBuffer)) {
      return NextResponse.json({ success: false, error: "Unauthorized deletion attempt" }, { status: 403 });
    }

    const filepath = join(process.cwd(), "public", "uploads", filename);
    
    // Use fs/promises unlink to delete the file
    const { unlink } = require("fs/promises");
    if (existsSync(filepath)) {
      await unlink(filepath);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[DELETE /api/upload]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
