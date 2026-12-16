import { db } from "@/server/db/prisma";
import { canAccessAuthorContent } from "@/server/privacy";

export async function getReels(userId: string, skip = 0, limit = 10) {
  // 1. Get blocked/muted users
  const blockedRecords = await db.blockedUser.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true }
  });
  
  const blockedUserIds = blockedRecords.map(r => 
    r.blockerId === userId ? r.blockedId : r.blockerId
  );

  const mutedRecords = await db.mutedUser.findMany({
    where: { muterId: userId },
    select: { mutedId: true }
  });
  const mutedUserIds = mutedRecords.map(r => r.mutedId);

  // 2. Get accepted users this user is following
  const followingRecords = await db.follow.findMany({
    where: { followerId: userId, status: "ACCEPTED" },
    select: { followingId: true }
  });
  const followingIds = followingRecords.map(r => r.followingId);

  const excludedUserIds = [...new Set([...blockedUserIds, ...mutedUserIds])];

  // 3. Query Reels
  // Conditions:
  // - Author is not blocked/muted
  // - Reel is not from a private account UNLESS following them OR is own reel
  const reels = await db.reel.findMany({
    skip,
    take: limit,
    orderBy: { createdAt: "desc" },
    where: {
      userId: { notIn: excludedUserIds },
      user: {
        OR: [
          { profile: { isPrivate: false } },
          { id: { in: [...followingIds, userId] } }
        ]
      }
    },
    include: {
      user: {
        select: { id: true, username: true, name: true, image: true, profile: { select: { isVerified: true, verificationTier: true } } }
      },
      audio: true,
      _count: { select: { likes: true, comments: true } },
      likes: { where: { userId }, select: { id: true } },
      saves: { where: { userId }, select: { id: true } },
    }
  });

  return reels.map(reel => ({
    ...reel,
    isLikedByMe: reel.likes.length > 0,
    isSavedByMe: reel.saves.length > 0,
    likes: undefined,
    saves: undefined
  }));
}

export async function getProfileReels(username: string, currentUserId: string, skip = 0, limit = 12) {
  const targetUser = await db.user.findUnique({
    where: { username },
    include: { profile: true }
  });

  if (!targetUser) return null;

  // Privacy & Block Check (requires ACCEPTED follow if private, and no bidirectional block)
  const access = await canAccessAuthorContent(
    currentUserId || null,
    targetUser.id,
    Boolean(targetUser.profile?.isPrivate)
  );
  if (!access.allowed) return [];

  const reels = await db.reel.findMany({
    skip,
    take: limit,
    orderBy: { createdAt: "desc" },
    where: { userId: targetUser.id },
    include: {
      _count: { select: { likes: true, comments: true } }
    }
  });

  return reels;
}
