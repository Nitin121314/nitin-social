import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { z } from "zod";
import { canAccessAuthorContent, getBlockedUserIds } from "@/server/privacy";
import { createNotification } from "@/server/notifications";

const commentSchema = z.object({
  content: z.string().min(1, "Comment cannot be empty").max(1000, "Comment is too long"),
  parentId: z.string().optional(),
});

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ postId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    const viewerId = session?.user?.id ?? null;
    const { postId } = await params;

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
      viewerId,
      post.userId,
      Boolean(post.user.profile?.isPrivate)
    );
    if (!access.allowed) {
      return NextResponse.json(
        { success: false, error: access.reason === "unauthenticated" ? "Unauthorized" : "Forbidden" },
        { status: access.reason === "unauthenticated" ? 401 : 403 }
      );
    }

    const blockedIds = await getBlockedUserIds(viewerId);
    const blockedFilter = blockedIds.length > 0 ? { userId: { notIn: blockedIds } } : {};

    const comments = await db.comment.findMany({
      where: { postId, parentId: null, ...blockedFilter }, // Top-level comments
      include: {
        user: {
          select: {
            id: true,
            username: true,
            name: true,
            image: true,
          },
        },
        _count: {
          select: { replies: true, likes: true },
        },
        replies: {
          where: blockedFilter,
          include: {
            user: {
              select: { id: true, username: true, name: true, image: true },
            },
          },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ success: true, data: comments });
  } catch (error) {
    console.error("[GET /api/posts/comments]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(
  req: Request,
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
        disableComments: true,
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
      return NextResponse.json({ success: false, error: "Cannot comment on this post" }, { status: 403 });
    }

    if (post.disableComments) {
      return NextResponse.json({ success: false, error: "Comments are disabled for this post" }, { status: 403 });
    }

    const body = await req.json().catch(() => null);
    if (!body) return NextResponse.json({ success: false, error: "Invalid body" }, { status: 400 });

    const result = commentSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error.issues[0].message },
        { status: 400 }
      );
    }

    if (result.data.parentId) {
      const parentComment = await db.comment.findUnique({
        where: { id: result.data.parentId },
        select: { id: true, postId: true },
      });
      if (!parentComment || parentComment.postId !== postId) {
        return NextResponse.json({ success: false, error: "Invalid parent comment" }, { status: 400 });
      }
    }

    const comment = await db.comment.create({
      data: {
        userId: session.user.id,
        postId,
        content: result.data.content,
        parentId: result.data.parentId || null,
      },
      include: {
        user: {
          select: { id: true, username: true, name: true, image: true },
        },
      },
    });

    if (post.userId !== session.user.id && !result.data.parentId) {
      await createNotification({
        recipientId: post.userId,
        senderId: session.user.id,
        type: "COMMENT",
        entityId: comment.id,
      });
    }

    return NextResponse.json({ success: true, data: comment });
  } catch (error) {
    console.error("[POST /api/posts/comments]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
