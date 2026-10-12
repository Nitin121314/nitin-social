import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ postId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    const { postId } = await params;

    const post = await db.post.findUnique({
      where: { id: postId },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            name: true,
            image: true,
            profile: {
              select: { isPrivate: true }
            }
          }
        },
        media: {
          orderBy: { order: "asc" }
        },
        _count: {
          select: { likes: true, comments: true }
        }
      }
    });

    if (!post) {
      return NextResponse.json({ success: false, error: "Post not found" }, { status: 404 });
    }

    // Privacy check
    if (post.user.profile?.isPrivate && session?.user?.id !== post.userId) {
      if (!session?.user?.id) {
         return NextResponse.json({ success: false, error: "Post is private" }, { status: 403 });
      }
      
      const follow = await db.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId: session.user.id,
            followingId: post.userId
          }
        }
      });
      
      if (!follow) {
        return NextResponse.json({ success: false, error: "Post is private and you do not follow the author" }, { status: 403 });
      }
    }

    // Optional: add boolean to tell client if current user liked/saved it
    let hasLiked = false;
    let hasSaved = false;

    if (session?.user?.id) {
      const [like, saved] = await Promise.all([
        db.postLike.findUnique({
          where: { postId_userId: { postId, userId: session.user.id } }
        }),
        db.savedPost.findUnique({
          where: { postId_userId: { postId, userId: session.user.id } }
        })
      ]);
      hasLiked = !!like;
      hasSaved = !!saved;
    }

    return NextResponse.json({ success: true, data: { ...post, hasLiked, hasSaved } });
  } catch (error) {
    console.error("[GET /api/posts/[id]]", error);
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

    const post = await db.post.findUnique({
      where: { id: postId },
      select: { userId: true }
    });

    if (!post) {
      return NextResponse.json({ success: true, alreadyDeleted: true });
    }

    if (post.userId !== session.user.id) {
      return NextResponse.json({ success: false, error: "Forbidden: You do not own this post" }, { status: 403 });
    }

    // Deleting the post will cascade delete media, likes, saves, comments due to schema onDelete: Cascade
    await db.post.delete({
      where: { id: postId }
    });
    
    // Also cleanup notifications
    await db.notification.deleteMany({
      where: {
        entityId: postId,
        type: { in: ["LIKE", "COMMENT"] } // Add other post-related notification types if any
      }
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[DELETE /api/posts/[id]]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
