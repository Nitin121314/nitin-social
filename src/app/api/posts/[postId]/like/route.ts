import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { canAccessAuthorContent } from "@/server/privacy";
import { createNotification } from "@/server/notifications";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ postId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { postId } = await params;

    // Verify post exists & check privacy/block
    const post = await db.post.findUnique({
      where: { id: postId },
      select: {
        id: true,
        userId: true,
        user: { select: { profile: { select: { isPrivate: true } } } },
      },
    });
    if (!post) {
      return NextResponse.json({ success: false, error: "Post not found" }, { status: 404 });
    }

    const access = await canAccessAuthorContent(
      session.user.id,
      post.userId,
      Boolean(post.user.profile?.isPrivate)
    );
    if (!access.allowed) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    // Idempotent like (prevent duplicate errors)
    const existingLike = await db.postLike.findUnique({
      where: {
        postId_userId: {
          userId: session.user.id,
          postId,
        }
      }
    });

    if (existingLike) {
      return NextResponse.json({ success: true, alreadyLiked: true });
    }

    await db.postLike.create({
      data: {
        userId: session.user.id,
        postId,
      }
    });

    // Notify post owner
    if (post.userId !== session.user.id) {
      await createNotification({
        recipientId: post.userId,
        senderId: session.user.id,
        type: "LIKE",
        entityId: postId,
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[POST /api/posts/like]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ postId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { postId } = await params;

    // Idempotent unlike
    const existingLike = await db.postLike.findUnique({
      where: {
        postId_userId: {
          userId: session.user.id,
          postId,
        }
      }
    });

    if (!existingLike) {
      return NextResponse.json({ success: true, alreadyUnliked: true });
    }

    await db.postLike.delete({
      where: {
        postId_userId: {
          userId: session.user.id,
          postId,
        }
      }
    });

    // Also remove the notification if it exists (cleanup)
    await db.notification.deleteMany({
      where: {
        senderId: session.user.id,
        entityId: postId,
        type: "LIKE"
      }
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[DELETE /api/posts/like]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
