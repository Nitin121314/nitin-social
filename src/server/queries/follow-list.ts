"use server";

import { db } from "@/server/db/prisma";

export async function getFollowers(username: string) {
  try {
    const user = await db.user.findUnique({
      where: { username },
      select: { id: true },
    });

    if (!user) return [];

    const followers = await db.follow.findMany({
      where: { followingId: user.id },
      include: {
        follower: {
          select: {
            id: true,
            name: true,
            username: true,
            image: true,
          }
        }
      },
      orderBy: { createdAt: "desc" }
    });

    return followers.map(f => f.follower);
  } catch (error) {
    console.error("Failed to get followers:", error);
    return [];
  }
}

export async function getFollowing(username: string) {
  try {
    const user = await db.user.findUnique({
      where: { username },
      select: { id: true },
    });

    if (!user) return [];

    const following = await db.follow.findMany({
      where: { followerId: user.id },
      include: {
        following: {
          select: {
            id: true,
            name: true,
            username: true,
            image: true,
          }
        }
      },
      orderBy: { createdAt: "desc" }
    });

    return following.map(f => f.following);
  } catch (error) {
    console.error("Failed to get following:", error);
    return [];
  }
}

export async function getBulkFollowingStatus(currentUserId: string, targetUserIds: string[]) {
  if (!currentUserId || !targetUserIds.length) return {};
  
  try {
    const follows = await db.follow.findMany({
      where: {
        followerId: currentUserId,
        followingId: { in: targetUserIds }
      }
    });

    const followingMap: Record<string, boolean> = {};
    follows.forEach(f => {
      followingMap[f.followingId] = true;
    });

    return followingMap;
  } catch (error) {
    console.error("Failed to get bulk following status:", error);
    return {};
  }
}
