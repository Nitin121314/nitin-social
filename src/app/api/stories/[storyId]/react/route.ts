import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { canAccessStoryContent } from "@/server/privacy";
import { createNotification } from "@/server/notifications";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ storyId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { reaction } = await req.json();
    if (!reaction) return NextResponse.json({ success: false, error: "Reaction required" }, { status: 400 });

    const { storyId } = await params;

    const story = await db.story.findUnique({
      where: { id: storyId },
      select: {
        userId: true,
        expiresAt: true,
        user: {
          select: {
            profile: { select: { isPrivate: true } },
            settings: { select: { storyPrivacy: true } },
          },
        },
      },
    });

    if (!story) return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });

    const storyAccess = await canAccessStoryContent(session.user.id, story);
    if (!storyAccess.allowed) {
      return NextResponse.json(
        { success: false, error: storyAccess.error || "Forbidden" },
        { status: storyAccess.status }
      );
    }

    // Upsert reaction
    await db.storyReaction.upsert({
      where: {
        storyId_userId: {
          storyId,
          userId: session.user.id
        }
      },
      update: {
        reaction
      },
      create: {
        storyId,
        userId: session.user.id,
        reaction
      }
    });

    // Notify owner if not self
    if (story.userId !== session.user.id) {
      await createNotification({
        type: "STORY_REACTION",
        recipientId: story.userId,
        senderId: session.user.id,
        entityId: storyId
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[POST /api/stories/[id]/react]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
