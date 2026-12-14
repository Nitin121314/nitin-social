"use server";

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { del } from "@vercel/blob";
import { getReels } from "@/server/queries/reels";
import { canAccessAuthorContent } from "@/server/privacy";
import { createNotification } from "@/server/notifications";
import { revalidatePath } from "next/cache";

const REEL_VIDEO_EXT_REGEX = /\.(mp4|mov|webm)$/i;
const LOCAL_DEV_REEL_UPLOAD_REGEX =
  /^\/uploads\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.(mp4|mov|webm)$/;

function getBlobToken(): string | undefined {
  return process.env.NITIN_PUBLIC_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN;
}

function isTrustedBlobReelUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (!host.endsWith(".public.blob.vercel-storage.com")) return false;
    if (parsed.pathname.includes("..") || parsed.pathname.includes("\\")) return false;
    if (parsed.search || parsed.hash) return false;
    return REEL_VIDEO_EXT_REGEX.test(parsed.pathname);
  } catch {
    return false;
  }
}

function isTrustedUserBlobReelUrl(value: string, userId: string): boolean {
  if (!isTrustedBlobReelUrl(value)) return false;
  try {
    const pathname = new URL(value).pathname.replace(/^\/+/, "");
    return pathname.startsWith(`reels/${userId}/`);
  } catch {
    return false;
  }
}

function isAllowedReelVideoUrl(value: string): boolean {
  if (isTrustedBlobReelUrl(value)) return true;
  if ((!getBlobToken() || process.env.NODE_ENV !== "production") && LOCAL_DEV_REEL_UPLOAD_REGEX.test(value)) {
    return true;
  }
  return false;
}

export async function fetchReelsAction(page: number) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new Error("Unauthorized");

  const limit = 5;
  const skip = (page - 1) * limit;

  const reels = await getReels(session.user.id, skip, limit);
  
  return {
    reels,
    hasMore: reels.length === limit
  };
}

export async function createReelAction(videoUrl: string, caption: string) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new Error("Unauthorized");

  const cleanVideoUrl = typeof videoUrl === "string" ? videoUrl.trim() : "";
  if (!cleanVideoUrl) throw new Error("Video URL is required");
  if (!isAllowedReelVideoUrl(cleanVideoUrl)) {
    throw new Error("Invalid Reel video URL.");
  }

  const cleanCaption = typeof caption === "string" ? caption : "";

  // Extract hashtags from caption
  const hashtags = cleanCaption
    ? Array.from(new Set(cleanCaption.match(/#[a-zA-Z0-9_]+/g)?.map(tag => tag.slice(1).toLowerCase()) || []))
    : [];

  try {
    const reel = await db.reel.create({
      data: {
        userId: session.user.id,
        videoUrl: cleanVideoUrl,
        caption: cleanCaption,
        hashtags: hashtags.length > 0 ? {
          create: hashtags.map(tag => ({
            hashtag: {
              connectOrCreate: {
                where: { name: tag },
                create: { name: tag }
              }
            }
          }))
        } : undefined
      }
    });

    revalidatePath("/reels");
    revalidatePath(`/${session.user.username}`);
    return { success: true, reelId: reel.id };
  } catch (error) {
    const blobToken = getBlobToken();
    if (blobToken && isTrustedUserBlobReelUrl(cleanVideoUrl, session.user.id)) {
      const existingReel = await db.reel
        .findFirst({ where: { videoUrl: cleanVideoUrl }, select: { id: true } })
        .catch(() => ({ id: "skip" }));
      if (!existingReel) {
        await del(cleanVideoUrl, { token: blobToken }).catch(() => {});
      }
    }
    throw error;
  }
}

export async function toggleReelLikeAction(reelId: string) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new Error("Unauthorized");

  const reel = await db.reel.findUnique({
    where: { id: reelId },
    select: {
      userId: true,
      user: { select: { profile: { select: { isPrivate: true } } } },
    },
  });
  if (!reel) throw new Error("Reel not found");

  const access = await canAccessAuthorContent(
    session.user.id,
    reel.userId,
    Boolean(reel.user.profile?.isPrivate)
  );
  if (!access.allowed) throw new Error("Forbidden");

  const existingLike = await db.reelLike.findUnique({
    where: { reelId_userId: { reelId, userId: session.user.id } }
  });

  if (existingLike) {
    await db.reelLike.delete({ where: { id: existingLike.id } });
    return { liked: false };
  } else {
    await db.reelLike.create({ data: { reelId, userId: session.user.id } });

    if (reel.userId !== session.user.id) {
      await createNotification({
        recipientId: reel.userId,
        senderId: session.user.id,
        type: "REEL_LIKE",
        entityId: reelId,
      });
    }

    return { liked: true };
  }
}

export async function toggleReelSaveAction(reelId: string) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new Error("Unauthorized");

  const reel = await db.reel.findUnique({
    where: { id: reelId },
    select: {
      userId: true,
      user: { select: { profile: { select: { isPrivate: true } } } },
    },
  });
  if (!reel) throw new Error("Reel not found");

  const access = await canAccessAuthorContent(
    session.user.id,
    reel.userId,
    Boolean(reel.user.profile?.isPrivate)
  );
  if (!access.allowed) throw new Error("Forbidden");

  const existingSave = await db.reelSave.findUnique({
    where: { reelId_userId: { reelId, userId: session.user.id } }
  });

  if (existingSave) {
    await db.reelSave.delete({ where: { id: existingSave.id } });
    return { saved: false };
  } else {
    await db.reelSave.create({ data: { reelId, userId: session.user.id } });
    return { saved: true };
  }
}

export async function deleteReelAction(reelId: string) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new Error("Unauthorized");

  const reel = await db.reel.findUnique({ where: { id: reelId } });
  
  if (!reel) throw new Error("Reel not found");
  if (reel.userId !== session.user.id) throw new Error("Unauthorized to delete this reel");

  await db.reel.delete({ where: { id: reelId } });
  revalidatePath("/reels");
  return { success: true };
}
