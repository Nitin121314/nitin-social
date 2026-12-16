import { db } from "@/server/db/prisma";
import { Prisma } from "@prisma/client";

export type FeedFilterType = "all" | "follow" | "following";

export async function getPersonalizedFeedPosts(
  userId: string,
  limit = 20,
  cursor?: string,
  feedType: FeedFilterType = "all"
) {
  // 1. Get users this user has blocked or is blocked by
  const blockedRecords = await db.blockedUser.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true }
  });
  
  const blockedUserIds = blockedRecords.map(r => 
    r.blockerId === userId ? r.blockedId : r.blockerId
  );

  // 2. Get users this user is following
  const followingRecords = await db.follow.findMany({
    where: { followerId: userId, status: "ACCEPTED" },
    select: { followingId: true }
  });
  const followingIds = followingRecords.map(r => r.followingId);

  // 3. Determine where clause based on feedType
  let feedWhere: Prisma.PostWhereInput;

  if (feedType === "following") {
    // Current user jin accounts ko follow karta hai, sirf un accounts ke posts
    feedWhere = {
      userId: { in: followingIds, notIn: blockedUserIds },
    };
  } else if (feedType === "follow") {
    // Current user ko jo accounts follow karte hain, un accounts ke posts
    const followerRecords = await db.follow.findMany({
      where: { followingId: userId, status: "ACCEPTED" },
      select: { followerId: true }
    });
    const followerIds = followerRecords.map(r => r.followerId);

    feedWhere = {
      userId: { in: followerIds, notIn: blockedUserIds },
      user: {
        OR: [
          { profile: { isPrivate: false } },
          { id: { in: followingIds } }
        ]
      }
    };
  } else {
    // Default "all": Platform-wide feed
    feedWhere = {
      userId: { notIn: blockedUserIds },
      user: {
        OR: [
          { profile: { isPrivate: false } },
          { id: { in: [...followingIds, userId] } }
        ]
      }
    };
  }

  // 4. Query posts
  const posts = await db.post.findMany({
    take: limit,
    ...(cursor && { skip: 1, cursor: { id: cursor } }),
    orderBy: { createdAt: "desc" },
    where: feedWhere,
    include: {
      user: {
        select: { id: true, username: true, name: true, image: true, profile: { select: { isVerified: true, verificationTier: true } } }
      },
      media: { orderBy: { order: "asc" } },
      _count: { select: { likes: true, comments: true } },
      // Check if current user liked/saved directly in DB to avoid fetching all records
      likes: { where: { userId }, select: { id: true } },
      saves: { where: { userId }, select: { id: true } },
    }
  });

  return posts.map(post => ({
    ...post,
    isLikedByMe: post.likes.length > 0,
    isSavedByMe: post.saves.length > 0,
    // Remove the arrays to keep payload clean
    likes: undefined,
    saves: undefined
  }));
}
