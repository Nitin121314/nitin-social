import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ storyId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { content } = await req.json();
    if (!content) return NextResponse.json({ success: false, error: "Content required" }, { status: 400 });

    const { storyId } = await params;

    const story = await db.story.findUnique({
      where: { id: storyId },
      include: {
        user: {
          include: { settings: true }
        }
      }
    });

    if (!story) return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
    
    // Block check
    if (story.userId !== session.user.id) {
      const isBlocked = await db.blockedUser.findFirst({
        where: {
          OR: [
            { blockerId: session.user.id, blockedId: story.userId },
            { blockerId: story.userId, blockedId: session.user.id }
          ]
        }
      });
      if (isBlocked) {
        return NextResponse.json({ success: false, error: "Cannot reply to this user" }, { status: 403 });
      }
    }

    // Privacy check
    const repliesPrivacy = story.user.settings?.storyRepliesPrivacy || "EVERYONE";
    if (repliesPrivacy === "NONE" && story.userId !== session.user.id) {
      return NextResponse.json({ success: false, error: "Replies not allowed" }, { status: 403 });
    }
    if (repliesPrivacy === "FOLLOWERS" && story.userId !== session.user.id) {
       const isFollowing = await db.follow.findFirst({
         where: { followerId: session.user.id, followingId: story.userId, status: "ACCEPTED" }
       });
       if (!isFollowing) {
         return NextResponse.json({ success: false, error: "Must be a follower to reply" }, { status: 403 });
       }
    }

    // Find or create direct conversation between currentUser and storyOwner
    // Ensure they are the only two members and it is not a group
    let conversation = await db.conversation.findFirst({
      where: {
        isGroup: false,
        AND: [
          { members: { some: { userId: session.user.id } } },
          { members: { some: { userId: story.userId } } }
        ]
      }
    });

    if (!conversation) {
      conversation = await db.conversation.create({
        data: {
          isGroup: false,
          members: {
            create: [
              { userId: session.user.id },
              { userId: story.userId }
            ]
          }
        }
      });
    }

    // Create the message with storyId
    const message = await db.message.create({
      data: {
        conversationId: conversation.id,
        senderId: session.user.id,
        content,
        storyId
      }
    });

    // Notify owner if not self
    if (story.userId !== session.user.id) {
      await db.notification.create({
        data: {
          type: "STORY_REPLY",
          recipientId: story.userId,
          senderId: session.user.id,
          entityId: storyId
        }
      });
    }

    return NextResponse.json({ success: true, data: message });
  } catch (error) {
    console.error("[POST /api/stories/[id]/reply]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
