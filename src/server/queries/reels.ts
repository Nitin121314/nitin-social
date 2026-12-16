import { Prisma } from "@prisma/client";
import { db } from "@/server/db/prisma";
import { canAccessAuthorContent } from "@/server/privacy";

const reelInclude = (userId: string) =>
  ({
    user: {
      select: {
        id: true,
        username: true,
        name: true,
        image: true,
        profile: { select: { isVerified: true, verificationTier: true } },
      },
    },
    audio: true,
    _count: { select: { likes: true, comments: true } },
    likes: { where: { userId }, select: { id: true } },
    saves: { where: { userId }, select: { id: true } },
  }) satisfies Prisma.ReelInclude;

export async function getReels(userId: string, skip = 0, limit = 10) {
  const safeSkip = Math.max(0, skip);
  const safeLimit = Math.max(1, limit);

  // 1. Gather block, mute, restrict, and accepted-follow sets concurrently
  const [blockedRecords, mutedRecords, restrictedRecords, followingRecords] = await Promise.all([
    db.blockedUser.findMany({
      where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
      select: { blockerId: true, blockedId: true },
    }),
    db.mutedUser.findMany({
      where: { muterId: userId },
      select: { mutedId: true },
    }),
    db.restrictedUser.findMany({
      where: { OR: [{ restricterId: userId }, { restrictedId: userId }] },
      select: { restricterId: true, restrictedId: true },
    }),
    db.follow.findMany({
      where: { followerId: userId, status: "ACCEPTED" },
      select: { followingId: true },
    }),
  ]);

  const blockedUserIds = blockedRecords.map((r) =>
    r.blockerId === userId ? r.blockedId : r.blockerId
  );
  const mutedUserIds = mutedRecords.map((r) => r.mutedId);
  const restrictedUserIds = restrictedRecords.map((r) =>
    r.restricterId === userId ? r.restrictedId : r.restricterId
  );
  const followingIds = followingRecords.map((r) => r.followingId);

  const excludedUserIds = Array.from(
    new Set([...blockedUserIds, ...mutedUserIds, ...restrictedUserIds])
  );
  const safeFollowingIds = followingIds.filter((id) => !excludedUserIds.includes(id));
  const personalizedAuthorIds = Array.from(new Set([...safeFollowingIds, userId]));
  const excludedFromDiscoveryIds = Array.from(
    new Set([...excludedUserIds, ...personalizedAuthorIds])
  );

  // Priority 1: Eligible reels from followed creators (ACCEPTED) and own reels
  const personalizedWhere: Prisma.ReelWhereInput = {
    userId: { in: personalizedAuthorIds },
    videoUrl: { not: "" },
  };

  // Priority 2: Discovery fallback from public eligible creators (includes users with profile === null)
  const publicFallbackWhere: Prisma.ReelWhereInput = {
    userId: { notIn: excludedFromDiscoveryIds },
    videoUrl: { not: "" },
    user: {
      OR: [
        { profile: { is: null } },
        { profile: { is: { isPrivate: false } } },
      ],
    },
  };

  const personalizedTotal = await db.reel.count({ where: personalizedWhere });

  let personalizedReels: Awaited<
    ReturnType<typeof db.reel.findMany<{ include: ReturnType<typeof reelInclude> }>>
  > = [];
  let fallbackReels: Awaited<
    ReturnType<typeof db.reel.findMany<{ include: ReturnType<typeof reelInclude> }>>
  > = [];

  if (safeSkip < personalizedTotal) {
    personalizedReels = await db.reel.findMany({
      skip: safeSkip,
      take: safeLimit,
      orderBy: { createdAt: "desc" },
      where: personalizedWhere,
      include: reelInclude(userId),
    });

    const remaining = safeLimit - personalizedReels.length;
    if (remaining > 0) {
      fallbackReels = await db.reel.findMany({
        skip: 0,
        take: remaining,
        orderBy: { createdAt: "desc" },
        where: publicFallbackWhere,
        include: reelInclude(userId),
      });
    }
  } else {
    const fallbackSkip = safeSkip - personalizedTotal;
    fallbackReels = await db.reel.findMany({
      skip: fallbackSkip,
      take: safeLimit,
      orderBy: { createdAt: "desc" },
      where: publicFallbackWhere,
      include: reelInclude(userId),
    });
  }

  // Deduplicate and reject whitespace-only media URLs defensively
  const seenIds = new Set<string>();
  const combined = [...personalizedReels, ...fallbackReels].filter((reel) => {
    if (!reel.videoUrl || !reel.videoUrl.trim()) return false;
    if (seenIds.has(reel.id)) return false;
    seenIds.add(reel.id);
    return true;
  });

  return combined.map((reel) => ({
    ...reel,
    isLikedByMe: reel.likes.length > 0,
    isSavedByMe: reel.saves.length > 0,
    likes: undefined,
    saves: undefined,
  }));
}

export async function getProfileReels(
  username: string,
  currentUserId: string,
  skip = 0,
  limit = 12
) {
  const targetUser = await db.user.findUnique({
    where: { username },
    include: { profile: true },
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
      _count: { select: { likes: true, comments: true } },
    },
  });

  return reels;
}
