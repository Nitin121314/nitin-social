"use server";

import { db } from "@/server/db/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { canAccessAuthorContent, getBlockedUserIds } from "@/server/privacy";

export async function getFollowers(username: string) {
  try {
    const normalizedUsername = decodeURIComponent(username).toLowerCase().trim();
    const user = await db.user.findUnique({
      where: { username: normalizedUsername },
      select: {
        id: true,
        profile: { select: { isPrivate: true } },
      },
    });

    if (!user) return [];

    const session = await getServerSession(authOptions);
    const viewerId = session?.user?.id ?? null;

    const access = await canAccessAuthorContent(
      viewerId,
      user.id,
      Boolean(user.profile?.isPrivate)
    );
    if (!access.allowed) return [];

    const blockedIds = await getBlockedUserIds(viewerId);

    const followers = await db.follow.findMany({
      where: {
        followingId: user.id,
        status: "ACCEPTED",
        ...(blockedIds.length > 0 ? { followerId: { notIn: blockedIds } } : {}),
      },
      include: {
        follower: {
          select: {
            id: true,
            name: true,
            username: true,
            image: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return followers.map((f) => f.follower);
  } catch (error) {
    console.error("Failed to get followers:", error);
    return [];
  }
}

export async function getFollowing(username: string) {
  try {
    const normalizedUsername = decodeURIComponent(username).toLowerCase().trim();
    const user = await db.user.findUnique({
      where: { username: normalizedUsername },
      select: {
        id: true,
        profile: { select: { isPrivate: true } },
      },
    });

    if (!user) return [];

    const session = await getServerSession(authOptions);
    const viewerId = session?.user?.id ?? null;

    const access = await canAccessAuthorContent(
      viewerId,
      user.id,
      Boolean(user.profile?.isPrivate)
    );
    if (!access.allowed) return [];

    const blockedIds = await getBlockedUserIds(viewerId);

    const following = await db.follow.findMany({
      where: {
        followerId: user.id,
        status: "ACCEPTED",
        ...(blockedIds.length > 0 ? { followingId: { notIn: blockedIds } } : {}),
      },
      include: {
        following: {
          select: {
            id: true,
            name: true,
            username: true,
            image: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return following.map((f) => f.following);
  } catch (error) {
    console.error("Failed to get following:", error);
    return [];
  }
}

export async function getBulkFollowingStatus(currentUserId: string, targetUserIds: string[]) {
  if (!currentUserId || !targetUserIds.length) return {};

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || session.user.id !== currentUserId) {
      return {};
    }

    const follows = await db.follow.findMany({
      where: {
        followerId: session.user.id,
        followingId: { in: targetUserIds },
        status: "ACCEPTED",
      },
      select: { followingId: true },
    });

    const followingMap: Record<string, boolean> = {};
    follows.forEach((f) => {
      followingMap[f.followingId] = true;
    });

    return followingMap;
  } catch (error) {
    console.error("Failed to get bulk following status:", error);
    return {};
  }
}

export async function getBulkFollowStatuses(
  targetUserIds: string[]
): Promise<Record<string, "NONE" | "PENDING" | "ACCEPTED">> {
  if (!targetUserIds.length) return {};

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return {};
    }

    const follows = await db.follow.findMany({
      where: {
        followerId: session.user.id,
        followingId: { in: targetUserIds },
        status: { in: ["PENDING", "ACCEPTED"] },
      },
      select: { followingId: true, status: true },
    });

    const statusMap: Record<string, "NONE" | "PENDING" | "ACCEPTED"> = {};
    follows.forEach((f) => {
      if (f.status === "ACCEPTED" || f.status === "PENDING") {
        statusMap[f.followingId] = f.status;
      }
    });

    return statusMap;
  } catch (error) {
    console.error("Failed to get bulk follow statuses:", error);
    return {};
  }
}
