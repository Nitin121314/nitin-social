import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { z } from "zod";

export async function GET(req: Request, { params }: { params: Promise<{ reelId: string }> }) {
  try {
    const { reelId } = await params;
    const comments = await db.comment.findMany({
      where: { reelId, parentId: null },
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { id: true, username: true, image: true } },
        _count: { select: { likes: true, replies: true } }
      }
    });

    return NextResponse.json({ success: true, data: comments });
  } catch (error) {
    console.error("[GET /api/reels/[reelId]/comments]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}

const createCommentSchema = z.object({
  content: z.string().min(1, "Comment cannot be empty").max(1000),
  parentId: z.string().optional()
});

export async function POST(req: Request, { params }: { params: Promise<{ reelId: string }> }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { reelId } = await params;
    
    // Check if reel exists and if it's from a private account
    const reel = await db.reel.findUnique({
      where: { id: reelId },
      include: {
        user: { select: { id: true, profile: { select: { isPrivate: true } } } }
      }
    });

    if (!reel) {
      return NextResponse.json({ success: false, error: "Reel not found" }, { status: 404 });
    }

    // Block check
    const isBlocked = await db.blockedUser.findFirst({
      where: {
        OR: [
          { blockerId: session.user.id, blockedId: reel.userId },
          { blockerId: reel.userId, blockedId: session.user.id }
        ]
      }
    });
    
    if (isBlocked) {
      return NextResponse.json({ success: false, error: "Cannot comment on this reel" }, { status: 403 });
    }

    const body = await req.json().catch(() => null);
    if (!body) return NextResponse.json({ success: false, error: "Invalid request" }, { status: 400 });

    const result = createCommentSchema.safeParse(body);
    if (!result.success) return NextResponse.json({ success: false, error: result.error.issues[0].message }, { status: 400 });

    const comment = await db.comment.create({
      data: {
        reelId,
        userId: session.user.id,
        content: result.data.content,
        parentId: result.data.parentId || null
      },
      include: {
        user: { select: { id: true, username: true, image: true } },
        _count: { select: { likes: true, replies: true } }
      }
    });

    // Create Notification
    if (reel.userId !== session.user.id) {
      await db.notification.create({
        data: {
          recipientId: reel.userId,
          senderId: session.user.id,
          type: "COMMENT",
          entityId: comment.id
        }
      });
    }

    return NextResponse.json({ success: true, data: comment });
  } catch (error) {
    console.error("[POST /api/reels/[reelId]/comments]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
