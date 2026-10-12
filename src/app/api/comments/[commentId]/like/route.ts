import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ commentId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { commentId } = await params;

    const comment = await db.comment.findUnique({
      where: { id: commentId },
      select: { id: true, userId: true }
    });

    if (!comment) {
      return NextResponse.json({ success: false, error: "Comment not found" }, { status: 404 });
    }

    const existingLike = await db.commentLike.findUnique({
      where: {
        commentId_userId: {
          userId: session.user.id,
          commentId,
        }
      }
    });

    if (existingLike) {
      return NextResponse.json({ success: true, alreadyLiked: true });
    }

    await db.commentLike.create({
      data: {
        userId: session.user.id,
        commentId,
      }
    });

    // Notify comment owner
    if (comment.userId !== session.user.id) {
      await db.notification.create({
        data: {
          recipientId: comment.userId,
          senderId: session.user.id,
          type: "LIKE",
          entityId: commentId,
        }
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[POST /api/comments/[id]/like]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ commentId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { commentId } = await params;

    const existingLike = await db.commentLike.findUnique({
      where: {
        commentId_userId: {
          userId: session.user.id,
          commentId,
        }
      }
    });

    if (!existingLike) {
      return NextResponse.json({ success: true, alreadyUnliked: true });
    }

    await db.commentLike.delete({
      where: {
        commentId_userId: {
          userId: session.user.id,
          commentId,
        }
      }
    });

    await db.notification.deleteMany({
      where: {
        senderId: session.user.id,
        entityId: commentId,
        type: "LIKE"
      }
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[DELETE /api/comments/[id]/like]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
