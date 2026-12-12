import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { del } from "@vercel/blob";

const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|gif|avif)$/i;
const LOCAL_DEV_UPLOAD_REGEX =
  /^\/uploads\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.(jpe?g|png|webp|gif|avif)$/;

function getBlobToken(): string | undefined {
  return process.env.NITIN_PUBLIC_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN;
}

function isTrustedBlobImageUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (!host.endsWith(".public.blob.vercel-storage.com")) return false;
    if (parsed.pathname.includes("..") || parsed.pathname.includes("\\")) return false;
    if (parsed.search || parsed.hash) return false;
    return IMAGE_EXT_REGEX.test(parsed.pathname);
  } catch {
    return false;
  }
}

function isAllowedProfileImageUrl(value: string): boolean {
  return isTrustedBlobImageUrl(value) || LOCAL_DEV_UPLOAD_REGEX.test(value);
}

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

    const { name, username, bio, website, gender, isPrivate, imageUrl } = body as Record<string, unknown>;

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

    // ── Avatar URL validation (Blob URL, local /uploads UUID, or null) ────
    let nextImage: string | null | undefined;
    if (imageUrl !== undefined) {
      if (imageUrl === null) {
        nextImage = null;
      } else if (typeof imageUrl === "string") {
        const trimmedUrl = imageUrl.trim();
        if (!trimmedUrl || !isAllowedProfileImageUrl(trimmedUrl)) {
          return NextResponse.json(
            { error: "Invalid profile image URL." },
            { status: 422 }
          );
        }
        nextImage = trimmedUrl;
      } else {
        return NextResponse.json(
          { error: "Invalid profile image URL." },
          { status: 422 }
        );
      }
    }

    const existingUser =
      nextImage !== undefined
        ? await db.user.findUnique({
            where: { id: session.user.id },
            select: { image: true },
          })
        : null;

    // ── Update User (name, username, image) ──────────────────────────────
    const updatedUser = await db.user.update({
      where: { id: session.user.id },
      data: {
        ...(cleanName     !== undefined && { name: cleanName }),
        ...(cleanUsername !== undefined && { username: cleanUsername }),
        ...(nextImage     !== undefined && { image: nextImage }),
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

    // ── Non-fatal cleanup of replaced Vercel Blob avatar ─────────────────
    const previousImage = existingUser?.image;
    const blobToken = getBlobToken();
    if (
      nextImage !== undefined &&
      previousImage &&
      previousImage !== updatedUser.image &&
      isTrustedBlobImageUrl(previousImage) &&
      blobToken
    ) {
      try {
        await del(previousImage, { token: blobToken });
      } catch (cleanupErr) {
        console.error("[PATCH /api/profile] Non-fatal old avatar cleanup error:", cleanupErr);
      }
    }

    return NextResponse.json({ success: true, user: updatedUser });
  } catch (err) {
    console.error("[PATCH /api/profile]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
