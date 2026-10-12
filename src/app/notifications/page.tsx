import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { redirect } from "next/navigation";
import { NotificationsClient } from "@/components/notifications/NotificationsClient";

export const metadata = {
  title: "Notifications",
};

export default async function NotificationsPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    redirect("/login");
  }

  // Fetch notifications
  const notifications = await db.notification.findMany({
    where: {
      recipientId: session.user.id
    },
    include: {
      sender: {
        select: {
          id: true,
          username: true,
          name: true,
          image: true,
        }
      }
    },
    orderBy: { createdAt: "desc" },
    take: 50 // Pagination limits
  });

  // Mark all as read simply by visiting
  await db.notification.updateMany({
    where: {
      recipientId: session.user.id,
      isRead: false
    },
    data: {
      isRead: true
    }
  });

  // Collect sender IDs and entity IDs
  const senderIds = new Set<string>();
  const postEntityIds = new Set<string>();
  const reelEntityIds = new Set<string>();

  notifications.forEach(n => {
    if (n.senderId) senderIds.add(n.senderId);
    
    if (n.entityId) {
      if (n.type.startsWith("REEL_")) {
        reelEntityIds.add(n.entityId);
      } else {
        postEntityIds.add(n.entityId);
      }
    }
  });

  // Fetch follow status for all senders
  const followingMap: Record<string, boolean> = {};
  if (senderIds.size > 0) {
    const follows = await db.follow.findMany({
      where: {
        followerId: session.user.id,
        followingId: { in: Array.from(senderIds) },
        status: "ACCEPTED" // Assuming accepted means following
      }
    });
    follows.forEach(f => {
      followingMap[f.followingId] = true;
    });
  }

  // Fetch media thumbnails for posts and reels
  const mediaMap: Record<string, string> = {};

  if (postEntityIds.size > 0) {
    const postMedias = await db.postMedia.findMany({
      where: {
        postId: { in: Array.from(postEntityIds) }
      },
      orderBy: { order: 'asc' }
    });
    
    // Group by postId and just take the first one
    postMedias.forEach(media => {
      if (!mediaMap[media.postId]) {
        mediaMap[media.postId] = media.url;
      }
    });
  }

  if (reelEntityIds.size > 0) {
    const reels = await db.reel.findMany({
      where: {
        id: { in: Array.from(reelEntityIds) }
      },
      select: { id: true, videoUrl: true, thumbnailUrl: true }
    });
    
    reels.forEach(reel => {
      // Prioritize thumbnail over videoUrl for thumbnails, but videoUrl is fine if it's rendered in an Image component? 
      // Next/Image won't render videoUrl directly if it's a video. Wait, Reel model has thumbnailUrl as String?.
      // If thumbnailUrl is not available, we can't easily display a video in an Image component. But we will try thumbnailUrl.
      if (reel.thumbnailUrl) {
        mediaMap[reel.id] = reel.thumbnailUrl;
      }
    });
  }

  return (
    <NotificationsClient 
      notifications={notifications}
      followingMap={followingMap}
      mediaMap={mediaMap}
      currentUserId={session.user.id}
    />
  );
}
