import { db } from "@/server/db/prisma";

export async function getExplorePosts(userId: string, skip = 0, limit = 21) {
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

  const excludedUserIds = [...new Set([...blockedUserIds, ...mutedUserIds, userId])];

  // 2. Query public posts (private posts are hidden from Explore unless followed, but we'll stick to public only for Explore)
  const posts = await db.post.findMany({
    skip,
    take: limit,
    orderBy: [
      { createdAt: "desc" }
    ],
    where: {
      userId: { notIn: excludedUserIds },
      user: {
        profile: { isPrivate: false }
      }
    },
    include: {
      user: {
        select: { id: true, username: true, name: true, image: true, profile: { select: { isVerified: true, verificationTier: true } } }
      },
      media: { orderBy: { order: "asc" } },
      _count: { select: { likes: true, comments: true } }
    }
  });

  return posts;
}

export async function getTrendingHashtags(limit = 10) {
  const trending = await db.hashtag.findMany({
    take: limit,
    orderBy: {
      posts: { _count: 'desc' }
    },
    include: {
      _count: {
        select: { posts: true }
      }
    }
  });

  return trending;
}

export async function getHashtagPosts(tag: string, userId: string, skip = 0, limit = 21) {
  const blockedRecords = await db.blockedUser.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true }
  });
  
  const blockedUserIds = blockedRecords.map(r => 
    r.blockerId === userId ? r.blockedId : r.blockerId
  );

  const posts = await db.post.findMany({
    skip,
    take: limit,
    orderBy: { createdAt: "desc" },
    where: {
      hashtags: {
        some: {
          hashtag: { name: tag }
        }
      },
      userId: { notIn: blockedUserIds },
      user: {
        profile: { isPrivate: false }
      }
    },
    include: {
      user: {
        select: { id: true, username: true, name: true, image: true, profile: { select: { isVerified: true, verificationTier: true } } }
      },
      media: { orderBy: { order: "asc" } },
      _count: { select: { likes: true, comments: true } }
    }
  });

  return posts;
}
