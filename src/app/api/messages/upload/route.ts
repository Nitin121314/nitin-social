import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { del } from "@vercel/blob";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { checkRateLimit, getClientIp, hashIdentifier } from "@/lib/rate-limit";

const MAX_MESSAGE_MEDIA_BYTES = 10 * 1024 * 1024; // 10 MB
const CLIENT_TOKEN_VALIDITY_MS = 10 * 60 * 1000; // 10 minutes

const ALLOWED_EXT_TO_MIMES: Record<string, string[]> = {
  jpg: ["image/jpeg"],
  jpeg: ["image/jpeg"],
  png: ["image/png"],
  webp: ["image/webp"],
  gif: ["image/gif"],
  avif: ["image/avif"],
  mp4: ["video/mp4", "audio/mp4"],
  mov: ["video/quicktime"],
  webm: ["video/webm", "audio/webm"],
  m4a: ["audio/mp4"],
  mp3: ["audio/mpeg"],
  ogg: ["audio/ogg"],
  wav: ["audio/wav"],
  aac: ["audio/aac"],
};

const ALL_ALLOWED_MIME_TYPES = new Set(
  Object.values(ALLOWED_EXT_TO_MIMES).flat()
);

const MESSAGE_FILENAME_REGEX =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.(jpg|jpeg|png|webp|gif|avif|mp4|mov|webm|m4a|mp3|ogg|wav|aac)$/;

function getBlobToken(): string | undefined {
  return process.env.NITIN_PUBLIC_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN;
}

function extractValidatedExtension(pathname: string, userId: string): string | null {
  const expectedPrefix = `messages/${userId}/`;
  if (
    !pathname.startsWith(expectedPrefix) ||
    pathname.includes("..") ||
    pathname.includes("\\") ||
    pathname.includes("?") ||
    pathname.includes("#")
  ) {
    return null;
  }

  const filename = pathname.slice(expectedPrefix.length);
  const match = MESSAGE_FILENAME_REGEX.exec(filename);
  if (!match) {
    return null;
  }

  return match[1].toLowerCase();
}

function isTrustedUserMessageBlobUrl(value: string, userId: string): boolean {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    if (!parsed.hostname.toLowerCase().endsWith(".public.blob.vercel-storage.com")) {
      return false;
    }
    if (parsed.search || parsed.hash) return false;

    const pathname = parsed.pathname.replace(/^\/+/, "");
    const expectedPrefix = `messages/${userId}/`;
    if (
      !pathname.startsWith(expectedPrefix) ||
      pathname.includes("..") ||
      pathname.includes("\\")
    ) {
      return false;
    }

    const leaf = pathname.slice(expectedPrefix.length);
    if (leaf.includes("/")) return false;
    return /\.(jpg|jpeg|png|webp|gif|avif|mp4|mov|webm|m4a|mp3|ogg|wav|aac)$/i.test(leaf);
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
      { directUploadAvailable: false, error: "Direct media upload storage is not configured." },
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
      checkRateLimit("message_upload_ip", ipHash, 30, 60 * 60 * 1000),
      checkRateLimit("message_upload_user", userId, 40, 60 * 60 * 1000),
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
        { error: "Direct media upload storage is not configured." },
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
        const ext = extractValidatedExtension(pathname, userId);
        if (!ext) {
          throw new Error("INVALID_PATHNAME");
        }

        const allowedMimesForExt = ALLOWED_EXT_TO_MIMES[ext];
        if (!allowedMimesForExt || allowedMimesForExt.length === 0) {
          throw new Error("INVALID_PATHNAME");
        }

        let tokenAllowedContentTypes = allowedMimesForExt;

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
              if (
                !ALL_ALLOWED_MIME_TYPES.has(normalizedMime) ||
                !allowedMimesForExt.includes(normalizedMime)
              ) {
                throw new Error("INVALID_CONTENT_TYPE");
              }
              tokenAllowedContentTypes = [normalizedMime];
            }
            if (meta.size !== undefined) {
              const size = Number(meta.size);
              if (!Number.isFinite(size) || size <= 0 || size > MAX_MESSAGE_MEDIA_BYTES) {
                throw new Error("INVALID_FILE_SIZE");
              }
            }
          }
        }

        return {
          allowedContentTypes: tokenAllowedContentTypes,
          maximumSizeInBytes: MAX_MESSAGE_MEDIA_BYTES,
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
      return NextResponse.json({ error: "Invalid message upload parameters." }, { status: 400 });
    }

    console.error("[POST /api/messages/upload] Token generation failed.");
    return NextResponse.json({ error: "Unable to authorize media upload." }, { status: 400 });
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
    if (!isTrustedUserMessageBlobUrl(url, session.user.id)) {
      return NextResponse.json({ error: "Invalid media URL." }, { status: 400 });
    }

    // Never delete media that is already referenced by an existing Message record
    const existingMessage = await db.message.findFirst({
      where: { mediaUrl: url },
      select: { id: true },
    });
    if (existingMessage) {
      return NextResponse.json(
        { error: "Cannot delete attached message media." },
        { status: 409 }
      );
    }

    await del(url, { token: blobToken });
    return NextResponse.json({ success: true });
  } catch {
    console.error("[DELETE /api/messages/upload] Failed to clean up unattached message Blob.");
    return NextResponse.json({ error: "Unable to clean up uploaded media." }, { status: 500 });
  }
}
