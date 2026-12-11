import { db } from "@/server/db/prisma";

export async function getPersonalizedStories(userId: string) {
  // 1. Get blocked users
  const blockedRecords = await db.blockedUser.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true }
  });
  
  const blockedUserIds = blockedRecords.map(r => 
    r.blockerId === userId ? r.blockedId : r.blockerId
  );

  // 2. Get accepted following
  const followingRecords = await db.follow.findMany({
    where: { followerId: userId, status: "ACCEPTED" },
    select: { followingId: true }
  });
  const followingIds = followingRecords.map(r => r.followingId);

  // 3. Query active stories
  const now = new Date();
  const stories = await db.story.findMany({
    where: {
      expiresAt: { gt: now },
      userId: { notIn: blockedUserIds },
      user: {
        OR: [
          { id: userId }, // Own stories always visible
          
          // Following users: visible if storyPrivacy is EVERYONE or FOLLOWERS (or null default)
          { 
            id: { in: followingIds },
            OR: [
              { settings: { is: null } }, 
              { settings: { is: { storyPrivacy: { in: ["FOLLOWERS", "EVERYONE"] } } } }
            ]
          },
          
          // Non-following users: visible if profile is public AND storyPrivacy is EVERYONE
          {
            id: { notIn: followingIds },
            OR: [
              { profile: { is: null } },
              { profile: { is: { isPrivate: false } } }
            ],
            settings: { is: { storyPrivacy: "EVERYONE" } }
          }
        ]
      }
    },
    include: {
      user: {
        select: { id: true, username: true, image: true }
      },
      views: {
        where: { userId },
        select: { id: true }
      },
      likes: {
        where: { userId },
        select: { id: true }
      }
    },
    orderBy: { createdAt: 'asc' }
  });

  // 4. Group by user
  const userStoriesMap = new Map();
  stories.forEach(story => {
    const storyUserId = story.user.id;
    if (!userStoriesMap.has(storyUserId)) {
      userStoriesMap.set(storyUserId, { user: story.user, stories: [], hasUnseen: false });
    }
    
    const isSeen = story.views.length > 0 || storyUserId === userId; // Own stories are implicitly "seen" to not highlight them to yourself
    
    if (!isSeen) {
      userStoriesMap.get(storyUserId).hasUnseen = true;
    }

    userStoriesMap.get(storyUserId).stories.push({
      id: story.id,
      mediaUrl: story.mediaUrl,
      type: story.type,
      createdAt: story.createdAt.toISOString(),
      expiresAt: story.expiresAt.toISOString(),
      isSeen,
      isLiked: story.likes.length > 0,
      originalAudioMuted: story.originalAudioMuted ?? false,
      originalVolume: story.originalVolume ?? 1.0,
      musicMuted: story.musicMuted ?? false,
      musicVolume: story.musicVolume ?? 1.0,
      audioTrackId: story.audioTrackId
    });
  });

  // Convert to array and sort:
  // 1. Current user first
  // 2. Users with unseen stories
  // 3. Users with only seen stories
  const result = Array.from(userStoriesMap.values()).sort((a, b) => {
    if (a.user.id === userId) return -1;
    if (b.user.id === userId) return 1;
    if (a.hasUnseen && !b.hasUnseen) return -1;
    if (!a.hasUnseen && b.hasUnseen) return 1;
    return 0;
  });

  return result;
}
