import { db } from "@/server/db/prisma";

export async function searchUsers(query: string, currentUserId: string, limit = 10) {
  const blockedRecords = await db.blockedUser.findMany({
    where: { OR: [{ blockerId: currentUserId }, { blockedId: currentUserId }] },
    select: { blockerId: true, blockedId: true }
  });
  
  const blockedUserIds = blockedRecords.map(r => 
    r.blockerId === currentUserId ? r.blockedId : r.blockerId
  );

  const users = await db.user.findMany({
    where: {
      id: { notIn: blockedUserIds },
      OR: [
        { username: { contains: query, mode: "insensitive" } },
        { name: { contains: query, mode: "insensitive" } },
      ]
    },
    take: limit,
    select: {
      id: true,
      username: true,
      name: true,
      image: true,
      profile: {
        select: { isVerified: true, verificationTier: true }
      }
    }
  });

  return users;
}

export async function searchHashtags(query: string, limit = 10) {
  const tags = await db.hashtag.findMany({
    where: {
      name: { contains: query, mode: "insensitive" }
    },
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

  return tags;
}
