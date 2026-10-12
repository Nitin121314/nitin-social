"use server";

import { db } from "@/server/db/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { revalidatePath } from "next/cache";

export async function sendMessageAction(conversationId: string, content: string | null, mediaUrl?: string | null, mediaType?: string | null, replyToId?: string | null) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new Error("Unauthorized");
  
  const senderId = session.user.id;

  // Verify membership
  const member = await db.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId: senderId } },
  });

  if (!member) throw new Error("Not a member of this conversation");

  // Create message
  const message = await db.message.create({
    data: {
      conversationId,
      senderId,
      content,
      mediaUrl,
      mediaType,
      replyToId,
    },
    include: {
      sender: {
        select: { id: true, username: true, image: true, name: true }
      },
      replyTo: {
        include: {
          sender: { select: { username: true } }
        }
      }
    }
  });

  // Update conversation updatedAt so it floats to top
  await db.conversation.update({
    where: { id: conversationId },
    data: { updatedAt: new Date() },
  });

  // Update sender's lastReadAt so they don't see their own message as unread
  await db.conversationMember.update({
    where: { id: member.id },
    data: { lastReadAt: new Date() },
  });

  revalidatePath(`/messages`);
  revalidatePath(`/messages/${conversationId}`);

  return message;
}

export async function markAsReadAction(conversationId: string) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return;
  
  try {
    const member = await db.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId: session.user.id } },
    });

    if (member) {
      await db.conversationMember.update({
        where: { id: member.id },
        data: { lastReadAt: new Date() },
      });
      revalidatePath(`/messages`);
    }
  } catch (error) {
    console.error("Failed to mark as read:", error);
  }
}

export async function startConversationAction(targetUserId: string) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new Error("Unauthorized");
  
  const currentUserId = session.user.id;

  if (currentUserId === targetUserId) {
    throw new Error("Cannot message yourself");
  }

  // Check block status - using existing BlockedUser model
  const blockCheck = await db.blockedUser.findFirst({
    where: {
      OR: [
        { blockerId: currentUserId, blockedId: targetUserId },
        { blockerId: targetUserId, blockedId: currentUserId },
      ],
    },
  });

  if (blockCheck) {
    throw new Error("You cannot message this user");
  }

  // Find or create
  const existingConv = await db.conversation.findFirst({
    where: {
      isGroup: false,
      AND: [
        { members: { some: { userId: currentUserId } } },
        { members: { some: { userId: targetUserId } } },
      ],
    },
  });

  if (existingConv) {
    return existingConv.id;
  }

  const newConv = await db.conversation.create({
    data: {
      isGroup: false,
      members: {
        create: [
          { userId: currentUserId },
          { userId: targetUserId },
        ],
      },
    },
  });

  revalidatePath(`/messages`);
  return newConv.id;
}
