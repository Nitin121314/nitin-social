import { db } from "@/server/db/prisma";

export async function getPersonalizedFeedPosts(userId: string, limit = 20, cursor?: string) {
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
    where: { followerId: userId },
    select: { followingId: true }
  });
  const followingIds = followingRecords.map(r => r.followingId);

  // 3. Query posts
  // Conditions:
  // - Author is not blocked
  // - Post is not from a private account UNLESS following them OR is own post
  const posts = await db.post.findMany({
    take: limit,
    ...(cursor && { skip: 1, cursor: { id: cursor } }),
    orderBy: { createdAt: "desc" },
    where: {
      userId: { notIn: blockedUserIds },
      user: {
        OR: [
          { profile: { isPrivate: false } },
          { id: { in: [...followingIds, userId] } }
        ]
      }
    },
    include: {
      user: {
        select: { id: true, username: true, name: true, image: true, profile: { select: { isVerified: true } } }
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
