import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { writeFile, mkdir } from "fs/promises";
import { join } from "path";
import { v4 as uuidv4 } from "uuid";
import { existsSync } from "fs";

// Allowed image MIME types
const ALLOWED_MIME_TYPES: Record<string, string> = {
  jpeg: "jpg",
  jpg:  "jpg",
  png:  "png",
  gif:  "gif",
  webp: "webp",
  avif: "avif",
};

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

// GET /api/profile — return own profile fields for Edit Profile form
export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = await db.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        name: true,
        username: true,
        image: true,
        profile: {
          select: { bio: true, website: true, gender: true, isPrivate: true },
        },
      },
    });

    if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

    return NextResponse.json({ success: true, user });
  } catch (err) {
    console.error("[GET /api/profile]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// PATCH /api/profile — update own profile
export async function PATCH(req: Request) {
  try {
    // ── Auth — always use session.user.id, never trust client-provided id ──
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    const { name, username, bio, website, gender, isPrivate, imageDataUrl } = body as Record<string, unknown>;

    // ── Username validation ──────────────────────────────────────────────
    let cleanUsername: string | undefined;
    if (username !== undefined) {
      cleanUsername = String(username).trim().toLowerCase();

      if (cleanUsername.length < 3 || cleanUsername.length > 30) {
        return NextResponse.json(
          { error: "Username must be between 3 and 30 characters.", field: "username" },
          { status: 422 }
        );
      }
      if (!/^[a-z0-9._]+$/.test(cleanUsername)) {
        return NextResponse.json(
          { error: "Username may only contain letters, numbers, dots, or underscores.", field: "username" },
          { status: 422 }
        );
      }
      // Server-side uniqueness check (excluding self)
      const taken = await db.user.findFirst({
        where: { username: cleanUsername, NOT: { id: session.user.id } },
        select: { id: true },
      });
      if (taken) {
        return NextResponse.json(
          { error: "This username is already taken. Please choose another.", field: "username" },
          { status: 409 }
        );
      }
    }

    // ── Name validation ──────────────────────────────────────────────────
    let cleanName: string | undefined;
    if (name !== undefined) {
      cleanName = String(name).trim().slice(0, 60);
    }

    // ── Bio validation ───────────────────────────────────────────────────
    let cleanBio: string | undefined;
    if (bio !== undefined) {
      cleanBio = String(bio).trim().slice(0, 500);
    }

    // ── Image validation + storage ───────────────────────────────────────
    let imageUrl: string | undefined;
    if (imageDataUrl !== undefined && imageDataUrl !== null) {
      if (typeof imageDataUrl !== "string" || !imageDataUrl.startsWith("data:image/")) {
        return NextResponse.json(
          { error: "Invalid image format. Must be a base64 data URL." },
          { status: 422 }
        );
      }

      // Parse: data:image/<ext>;base64,<data>
      const matches = imageDataUrl.match(/^data:image\/([a-zA-Z0-9+]+);base64,([A-Za-z0-9+/=]+)$/);
      if (!matches || !matches[1] || !matches[2]) {
        return NextResponse.json(
          { error: "Malformed image data. Please try a different image." },
          { status: 422 }
        );
      }

      const rawExt = matches[1].toLowerCase();
      const ext    = ALLOWED_MIME_TYPES[rawExt];
      if (!ext) {
        return NextResponse.json(
          { error: `Unsupported image type "${rawExt}". Use JPEG, PNG, WebP, GIF, or AVIF.` },
          { status: 422 }
        );
      }

      const buffer = Buffer.from(matches[2], "base64");
      if (buffer.length > MAX_IMAGE_BYTES) {
        return NextResponse.json(
          { error: "Image must be smaller than 10 MB." },
          { status: 422 }
        );
      }

      // Path-traversal-safe filename using UUID only
      const filename    = `${uuidv4()}.${ext}`;
      const uploadsDir  = join(process.cwd(), "public", "uploads");
      if (!existsSync(uploadsDir)) await mkdir(uploadsDir, { recursive: true });
      await writeFile(join(uploadsDir, filename), buffer);
      imageUrl = `/uploads/${filename}`;
    }

    // ── Update User (name, username, image) ──────────────────────────────
    const updatedUser = await db.user.update({
      where: { id: session.user.id },
      data: {
        ...(cleanName     !== undefined && { name: cleanName }),
        ...(cleanUsername !== undefined && { username: cleanUsername }),
        ...(imageUrl      !== undefined && { image: imageUrl }),
      },
      select: { id: true, name: true, username: true, image: true },
    });

    // ── Upsert Profile (bio, website, gender, isPrivate) ─────────────────
    const profileData = {
      ...(cleanBio  !== undefined && { bio: cleanBio || null }),
      ...(website   !== undefined && { website: typeof website === "string" ? website.trim().slice(0, 500) || null : null }),
      ...(gender    !== undefined && { gender: typeof gender === "string" ? gender.trim().slice(0, 40) || null : null }),
      ...(isPrivate !== undefined && { isPrivate: Boolean(isPrivate) }),
    };

    if (Object.keys(profileData).length > 0) {
      await db.profile.upsert({
        where:  { userId: session.user.id },
        update: profileData,
        create: { userId: session.user.id, ...profileData },
      });
    }

    return NextResponse.json({ success: true, user: updatedUser });
  } catch (err) {
    console.error("[PATCH /api/profile]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
