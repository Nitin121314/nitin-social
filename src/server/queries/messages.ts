import { db } from "@/server/db/prisma";

/**
 * Fetch all conversations for a user, sorted by the latest message.
 */
export async function getUserConversations(userId: string) {
  const conversations = await db.conversation.findMany({
    where: {
      members: {
        some: { userId },
      },
    },
    include: {
      members: {
        include: {
          user: {
            select: {
              id: true,
              username: true,
              name: true,
              image: true,
              profile: {
                select: {
                  isVerified: true,
                  verificationTier: true,
                }
              }
            },
          },
        },
      },
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
        include: {
          sender: {
            select: { id: true, username: true }
          }
        }
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  return conversations.map((conv) => {
    const otherMembers = conv.members.filter((m) => m.userId !== userId);
    // Find current user's membership to check unread status
    const currentMember = conv.members.find((m) => m.userId === userId);
    const lastMessage = conv.messages[0];
    
    let unreadCount = 0;
    if (lastMessage && currentMember) {
      if (lastMessage.senderId !== userId && lastMessage.createdAt > currentMember.lastReadAt) {
         // In a real app we'd count them, but for this simpler version we just mark 1 if there's an unread message
         unreadCount = 1; 
      }
    }

    return {
      id: conv.id,
      otherUser: otherMembers[0]?.user,
      otherMemberLastReadAt: otherMembers[0]?.lastReadAt,
      lastMessage,
      unreadCount,
      updatedAt: conv.updatedAt,
    };
  });
}

/**
 * Get a specific conversation with pagination
 */
export async function getConversation(conversationId: string, userId: string) {
  // Ensure the user is a member
  const member = await db.conversationMember.findUnique({
    where: {
      conversationId_userId: {
        conversationId,
        userId,
      },
    },
  });

  if (!member) {
    return null;
  }

  // Update lastReadAt
  await db.conversationMember.update({
    where: { id: member.id },
    data: { lastReadAt: new Date() },
  });

  const conversation = await db.conversation.findUnique({
    where: { id: conversationId },
    include: {
      members: {
        include: {
          user: {
            select: {
              id: true,
              username: true,
              name: true,
              image: true,
              profile: {
                select: {
                  isVerified: true,
                  verificationTier: true,
                }
              }
            },
          },
        },
      },
      messages: {
        orderBy: { createdAt: "asc" },
        // Simple implementation: load the last 50 messages. We can paginate later if needed.
        take: 50,
        include: {
          sender: {
            select: {
              id: true,
              username: true,
              image: true,
            }
          },
          replyTo: {
            include: {
              sender: { select: { username: true } }
            }
          }
        }
      },
    },
  });

  return conversation;
}

/**
 * Find or create a conversation between two users (1-on-1)
 */
export async function findOrCreateConversation(user1Id: string, user2Id: string) {
  // Check if conversation already exists (1-on-1)
  const existingConv = await db.conversation.findFirst({
    where: {
      isGroup: false,
      AND: [
        { members: { some: { userId: user1Id } } },
        { members: { some: { userId: user2Id } } },
      ],
    },
  });

  if (existingConv) {
    return existingConv.id;
  }

  // Create a new conversation
  const newConv = await db.conversation.create({
    data: {
      isGroup: false,
      members: {
        create: [
          { userId: user1Id },
          { userId: user2Id },
        ],
      },
    },
  });

  return newConv.id;
}
