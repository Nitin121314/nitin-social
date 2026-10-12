import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { z } from "zod";

const commentSchema = z.object({
  content: z.string().min(1, "Comment cannot be empty").max(1000, "Comment is too long"),
  parentId: z.string().optional(),
});

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ postId: string }> }
) {
  try {
    const { postId } = await params;

    const comments = await db.comment.findMany({
      where: { postId, parentId: null }, // Top-level comments
      include: {
        user: {
          select: {
            id: true,
            username: true,
            name: true,
            image: true,
          }
        },
        _count: {
          select: { replies: true, likes: true }
        },
        replies: {
          include: {
            user: {
              select: { id: true, username: true, name: true, image: true }
            }
          },
          orderBy: { createdAt: "asc" }
        }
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

    // Verify post exists
    const post = await db.post.findUnique({ where: { id: postId }, select: { id: true, userId: true, disableComments: true } });
    if (!post) {
      return NextResponse.json({ success: false, error: "Post not found" }, { status: 404 });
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

    const comment = await db.comment.create({
      data: {
        userId: session.user.id,
        postId,
        content: result.data.content,
        parentId: result.data.parentId || null,
      },
      include: {
        user: {
          select: { id: true, username: true, name: true, image: true }
        }
      }
    });

    // Notify post owner (if it's not a reply, or if it is a reply we could notify the parent comment owner, but keeping it simple for now)
    if (post.userId !== session.user.id && !result.data.parentId) {
      await db.notification.create({
        data: {
          recipientId: post.userId,
          senderId: session.user.id,
          type: "COMMENT",
          entityId: comment.id,
        }
      });
    }

    return NextResponse.json({ success: true, data: comment });
  } catch (error) {
    console.error("[POST /api/posts/comments]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
