import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { del } from "@vercel/blob";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { checkRateLimit, getClientIp, hashIdentifier } from "@/lib/rate-limit";

const ALLOWED_REEL_MIME_TYPES = [
  "video/mp4",
  "video/quicktime",
  "video/webm",
];

const MAX_REEL_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB
const CLIENT_TOKEN_VALIDITY_MS = 10 * 60 * 1000; // 10 minutes
const REEL_FILENAME_REGEX =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.(mp4|mov|webm)$/;

function getBlobToken(): string | undefined {
  return process.env.NITIN_PUBLIC_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN;
}

function isValidUserReelPathname(pathname: string, userId: string): boolean {
  const expectedPrefix = `reels/${userId}/`;
  if (
    !pathname.startsWith(expectedPrefix) ||
    pathname.includes("..") ||
    pathname.includes("\\") ||
    pathname.includes("?") ||
    pathname.includes("#")
  ) {
    return false;
  }

  const filename = pathname.slice(expectedPrefix.length);
  return REEL_FILENAME_REGEX.test(filename);
}

function isTrustedUserReelBlobUrl(value: string, userId: string): boolean {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    if (!parsed.hostname.toLowerCase().endsWith(".public.blob.vercel-storage.com")) {
      return false;
    }
    if (parsed.search || parsed.hash) return false;

    const pathname = parsed.pathname.replace(/^\/+/, "");
    const expectedPrefix = `reels/${userId}/`;
    if (
      !pathname.startsWith(expectedPrefix) ||
      pathname.includes("..") ||
      pathname.includes("\\")
    ) {
      return false;
    }

    const leaf = pathname.slice(expectedPrefix.length);
    if (leaf.includes("/")) return false;
    return /\.(mp4|mov|webm)$/i.test(leaf);
  } catch {
    return false;
  }
}

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const directUploadAvailable = Boolean(getBlobToken());
  if (!directUploadAvailable) {
    return NextResponse.json(
      { directUploadAvailable: false, error: "Direct video upload storage is not configured." },
      { status: 503 }
    );
  }

  return NextResponse.json({ directUploadAvailable: true });
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;
    const ipHash = hashIdentifier(getClientIp(req));
    const [ipLimit, userLimit] = await Promise.all([
      checkRateLimit("reel_upload_ip", ipHash, 30, 60 * 60 * 1000),
      checkRateLimit("reel_upload_user", userId, 20, 60 * 60 * 1000),
    ]);

    if (!ipLimit.success || !userLimit.success) {
      return NextResponse.json(
        { error: "Too many upload requests. Please try again later." },
        { status: 429 }
      );
    }

    const blobToken = getBlobToken();
    if (!blobToken) {
      return NextResponse.json(
        { error: "Direct video upload storage is not configured." },
        { status: 503 }
      );
    }

    const body = (await req.json().catch(() => null)) as HandleUploadBody | null;
    if (!body || typeof body !== "object" || body.type !== "blob.generate-client-token") {
      return NextResponse.json({ error: "Invalid upload request." }, { status: 400 });
    }

    const jsonResponse = await handleUpload({
      token: blobToken,
      body,
      request: req,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        if (!isValidUserReelPathname(pathname, userId)) {
          throw new Error("INVALID_PATHNAME");
        }

        if (clientPayload) {
          let parsedPayload: unknown;
          try {
            parsedPayload = JSON.parse(clientPayload);
          } catch {
            throw new Error("INVALID_CLIENT_PAYLOAD");
          }

          if (parsedPayload && typeof parsedPayload === "object") {
            const meta = parsedPayload as Record<string, unknown>;
            if (meta.contentType !== undefined) {
              const normalizedMime = String(meta.contentType).split(";")[0].trim().toLowerCase();
              if (!ALLOWED_REEL_MIME_TYPES.includes(normalizedMime)) {
                throw new Error("INVALID_CONTENT_TYPE");
              }
            }
            if (meta.size !== undefined) {
              const size = Number(meta.size);
              if (!Number.isFinite(size) || size <= 0 || size > MAX_REEL_VIDEO_BYTES) {
                throw new Error("INVALID_FILE_SIZE");
              }
            }
          }
        }

        return {
          allowedContentTypes: ALLOWED_REEL_MIME_TYPES,
          maximumSizeInBytes: MAX_REEL_VIDEO_BYTES,
          addRandomSuffix: true,
          allowOverwrite: false,
          validUntil: Date.now() + CLIENT_TOKEN_VALIDITY_MS,
        };
      },
    });

    return NextResponse.json(jsonResponse);
  } catch (error: unknown) {
    const code = error instanceof Error ? error.message : "";
    if (
      code === "INVALID_PATHNAME" ||
      code === "INVALID_CLIENT_PAYLOAD" ||
      code === "INVALID_CONTENT_TYPE" ||
      code === "INVALID_FILE_SIZE"
    ) {
      return NextResponse.json({ error: "Invalid Reel upload parameters." }, { status: 400 });
    }

    console.error("[POST /api/reels/upload] Token generation failed.");
    return NextResponse.json({ error: "Unable to authorize video upload." }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const blobToken = getBlobToken();
    if (!blobToken) {
      return NextResponse.json({ error: "Storage is not configured." }, { status: 503 });
    }

    const body = (await req.json().catch(() => null)) as { url?: unknown } | null;
    const url = typeof body?.url === "string" ? body.url : "";
    if (!isTrustedUserReelBlobUrl(url, session.user.id)) {
      return NextResponse.json({ error: "Invalid media URL." }, { status: 400 });
    }

    // Never delete media that is already referenced by an existing Reel record
    const existingReel = await db.reel.findFirst({
      where: { videoUrl: url },
      select: { id: true },
    });
    if (existingReel) {
      return NextResponse.json({ error: "Cannot delete attached Reel media." }, { status: 409 });
    }

    await del(url, { token: blobToken });
    return NextResponse.json({ success: true });
  } catch {
    console.error("[DELETE /api/reels/upload] Failed to clean up unattached Reel Blob.");
    return NextResponse.json({ error: "Unable to clean up uploaded video." }, { status: 500 });
  }
}
