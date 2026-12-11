"use server";

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { getReels } from "@/server/queries/reels";
import { canAccessAuthorContent } from "@/server/privacy";
import { createNotification } from "@/server/notifications";
import { revalidatePath } from "next/cache";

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

  if (!videoUrl) throw new Error("Video URL is required");

  // Extract hashtags from caption
  const hashtags = caption 
    ? Array.from(new Set(caption.match(/#[a-zA-Z0-9_]+/g)?.map(tag => tag.slice(1).toLowerCase()) || []))
    : [];

  const reel = await db.reel.create({
    data: {
      userId: session.user.id,
      videoUrl,
      caption,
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
