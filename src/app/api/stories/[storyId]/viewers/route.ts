import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";

export async function GET(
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
    
    // Only owner can see viewers
    if (story.userId !== session.user.id) {
        return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const views = await db.storyView.findMany({
      where: { storyId },
      include: {
        user: { select: { id: true, username: true, image: true } }
      },
      orderBy: { createdAt: 'desc' }
    });

    const likes = await db.storyLike.findMany({
      where: { storyId }
    });

    const reactions = await db.storyReaction.findMany({
      where: { storyId }
    });

    // Merge them
    const viewersMap = new Map();
    
    views.forEach(v => {
      viewersMap.set(v.userId, {
        user: v.user,
        viewedAt: v.createdAt,
        liked: false,
        reaction: null
      });
    });

    likes.forEach(l => {
      if (viewersMap.has(l.userId)) {
        viewersMap.get(l.userId).liked = true;
      }
    });

    reactions.forEach(r => {
      if (viewersMap.has(r.userId)) {
        viewersMap.get(r.userId).reaction = r.reaction;
      }
    });

    return NextResponse.json({ 
        success: true, 
        data: Array.from(viewersMap.values()) 
    });
  } catch (error) {
    console.error("[GET /api/stories/[id]/viewers]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
