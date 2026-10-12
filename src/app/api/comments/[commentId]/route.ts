import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";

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

    const comment = await db.comment.findUnique({
      where: { id: commentId },
      select: { userId: true, postId: true, reelId: true }
    });

    if (!comment) {
      return NextResponse.json({ success: true, alreadyDeleted: true }); // Idempotent
    }

    // Only allow deletion if the user is the comment author OR the parent media author
    let parentMediaOwnerId: string | undefined = undefined;

    if (comment.postId) {
      const post = await db.post.findUnique({
        where: { id: comment.postId },
        select: { userId: true }
      });
      if (post) parentMediaOwnerId = post.userId;
    } else if (comment.reelId) {
      const reel = await db.reel.findUnique({
        where: { id: comment.reelId },
        select: { userId: true }
      });
      if (reel) parentMediaOwnerId = reel.userId;
    }

    if (comment.userId !== session.user.id && parentMediaOwnerId !== session.user.id) {
      return NextResponse.json({ success: false, error: "Forbidden: Not your comment or media" }, { status: 403 });
    }

    await db.comment.delete({
      where: { id: commentId }
    });

    // Cleanup notifications
    await db.notification.deleteMany({
      where: {
        entityId: commentId,
        type: "COMMENT"
      }
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[DELETE /api/comments/[id]]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
