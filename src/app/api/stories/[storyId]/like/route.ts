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

    const { storyId } = await params;

    const story = await db.story.findUnique({
      where: { id: storyId },
      select: { userId: true }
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
        return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      }
    }

    // Toggle like
    const existing = await db.storyLike.findUnique({
      where: {
        storyId_userId: {
          storyId,
          userId: session.user.id
        }
      }
    });

    if (existing) {
      await db.storyLike.delete({ where: { id: existing.id } });
      return NextResponse.json({ success: true, liked: false });
    } else {
      await db.storyLike.create({
        data: {
          storyId,
          userId: session.user.id
        }
      });
      
      // Notify owner if not self
      if (story.userId !== session.user.id) {
        await db.notification.create({
          data: {
            type: "STORY_LIKE",
            recipientId: story.userId,
            senderId: session.user.id,
            entityId: storyId
          }
        });
      }
      return NextResponse.json({ success: true, liked: true });
    }
  } catch (error) {
    console.error("[POST /api/stories/[id]/like]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
