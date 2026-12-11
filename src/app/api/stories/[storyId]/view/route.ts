import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { canAccessStoryContent } from "@/server/privacy";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ storyId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { storyId } = await params;

    // Prevent viewing own story from counting, optional, but standard.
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

    if (!story) return NextResponse.json({ success: false, error: "Story not found" }, { status: 404 });

    const storyAccess = await canAccessStoryContent(session.user.id, story);
    if (!storyAccess.allowed) {
      return NextResponse.json(
        { success: false, error: storyAccess.error || "Forbidden" },
        { status: storyAccess.status }
      );
    }
    
    if (story.userId !== session.user.id) {
      // Create view tracking record idempotently via upsert or find first
      const existingView = await db.storyView.findUnique({
        where: {
          storyId_userId: {
            storyId,
            userId: session.user.id
          }
        }
      });

      if (!existingView) {
        await db.storyView.create({
          data: {
            storyId,
            userId: session.user.id
          }
        });
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[POST /api/stories/[id]/view]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
