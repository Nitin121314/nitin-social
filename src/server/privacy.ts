import { db } from "@/server/db/prisma";

/**
 * Returns true if either user has blocked the other.
 */
export async function isBlockedBetween(
  userIdA: string | null | undefined,
  userIdB: string | null | undefined
): Promise<boolean> {
  if (!userIdA || !userIdB || userIdA === userIdB) {
    return false;
  }

  const block = await db.blockedUser.findFirst({
    where: {
      OR: [
        { blockerId: userIdA, blockedId: userIdB },
        { blockerId: userIdB, blockedId: userIdA },
      ],
    },
    select: { id: true },
  });

  return Boolean(block);
}

/**
 * Returns all user IDs blocked by or blocking the given user.
 */
export async function getBlockedUserIds(
  userId: string | null | undefined
): Promise<string[]> {
  if (!userId) {
    return [];
  }

  const blockedRecords = await db.blockedUser.findMany({
    where: {
      OR: [{ blockerId: userId }, { blockedId: userId }],
    },
    select: { blockerId: true, blockedId: true },
  });

  return Array.from(
    new Set(
      blockedRecords.map((r) => (r.blockerId === userId ? r.blockedId : r.blockerId))
    )
  );
}

export interface ContentAccessResult {
  allowed: boolean;
  reason: "ok" | "blocked" | "unauthenticated" | "private";
}

/**
 * Checks whether viewerId may access authorId's content (posts, reels, comments, highlights, follower lists).
 * - Owner is always allowed.
 * - Any bidirectional block denies access.
 * - Private profiles require an ACCEPTED follow relationship (PENDING never grants access).
 */
export async function canAccessAuthorContent(
  viewerId: string | null | undefined,
  authorId: string,
  isPrivate: boolean
): Promise<ContentAccessResult> {
  if (viewerId && viewerId === authorId) {
    return { allowed: true, reason: "ok" };
  }

  if (viewerId && (await isBlockedBetween(viewerId, authorId))) {
    return { allowed: false, reason: "blocked" };
  }

  if (!isPrivate) {
    return { allowed: true, reason: "ok" };
  }

  if (!viewerId) {
    return { allowed: false, reason: "unauthenticated" };
  }

  const acceptedFollow = await db.follow.findFirst({
    where: {
      followerId: viewerId,
      followingId: authorId,
      status: "ACCEPTED",
    },
    select: { id: true },
  });

  if (!acceptedFollow) {
    return { allowed: false, reason: "private" };
  }

  return { allowed: true, reason: "ok" };
}

/**
 * Checks whether viewerId may access and interact with an active story.
 * Enforces expiration, bidirectional blocks, private-profile acceptance, and storyPrivacy.
 */
export async function canAccessStoryContent(
  viewerId: string,
  story: {
    userId: string;
    expiresAt: Date;
    user: {
      profile: { isPrivate: boolean } | null;
      settings: { storyPrivacy: string } | null;
    };
  }
): Promise<{ allowed: boolean; status: number; error?: string }> {
  if (story.expiresAt <= new Date()) {
    return { allowed: false, status: 410, error: "Story has expired" };
  }

  const access = await canAccessAuthorContent(
    viewerId,
    story.userId,
    Boolean(story.user.profile?.isPrivate)
  );
  if (!access.allowed) {
    return { allowed: false, status: 403, error: "Forbidden" };
  }

  if (viewerId !== story.userId) {
    const storyPrivacy = story.user.settings?.storyPrivacy || "FOLLOWERS";
    if (storyPrivacy === "NONE") {
      return { allowed: false, status: 403, error: "Forbidden" };
    }
    if (storyPrivacy === "FOLLOWERS") {
      const isFollowing = await db.follow.findFirst({
        where: {
          followerId: viewerId,
          followingId: story.userId,
          status: "ACCEPTED",
        },
        select: { id: true },
      });
      if (!isFollowing) {
        return { allowed: false, status: 403, error: "Forbidden" };
      }
    }
  }

  return { allowed: true, status: 200 };
}
