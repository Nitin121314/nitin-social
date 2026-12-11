import { db } from "@/server/db/prisma";

export type NotificationType = 
  | "FOLLOW" 
  | "FOLLOW_REQUEST" 
  | "FOLLOW_ACCEPTED"
  | "LIKE" 
  | "COMMENT"
  | "REPLY"
  | "REEL_LIKE"
  | "REEL_COMMENT"
  | "STORY_LIKE"
  | "STORY_REACTION"
  | "STORY_REPLY"
  | "MESSAGE"
  | "MENTION";

interface CreateNotificationParams {
  recipientId: string;
  senderId: string;
  type: NotificationType;
  entityId?: string; // e.g. postId, commentId, reelId
}

export async function createNotification({
  recipientId,
  senderId,
  type,
  entityId,
}: CreateNotificationParams) {
  // 1. Do not notify if recipient is the sender
  if (recipientId === senderId) {
    return null;
  }

  // 2. Duplicate prevention
  // For LIKE, REEL_LIKE, FOLLOW, MESSAGE (pending on how granular)
  // We can just check if an unread notification of this exact type/sender/entity already exists
  const existingUnread = await db.notification.findFirst({
    where: {
      recipientId,
      senderId,
      type,
      entityId,
      isRead: false
    }
  });

  if (existingUnread) {
    return existingUnread; // Skip creating a duplicate spam
  }

  // Also, for LIKE, REEL_LIKE, FOLLOW, even if read, we might not want to create duplicates if it happened recently.
  // For simplicity, let's just create it. Real dedup for toggles usually deletes the notification on 'unlike' but we'll stick to a simple creation.
  
  // 3. Bidirectional block check - do not create if either user blocked the other
  const isBlocked = await db.blockedUser.findFirst({
    where: {
      OR: [
        { blockerId: recipientId, blockedId: senderId },
        { blockerId: senderId, blockedId: recipientId },
      ],
    },
    select: { id: true },
  });

  if (isBlocked) {
    return null;
  }

  // 4. Create Notification
  return await db.notification.create({
    data: {
      recipientId,
      senderId,
      type,
      entityId,
    }
  });
}
