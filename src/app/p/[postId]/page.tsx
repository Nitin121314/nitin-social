import { db } from "@/server/db/prisma";
import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { PostDetailViewer } from "@/components/post/PostDetailViewer";

export default async function PostDetailPage({ params }: { params: Promise<{ postId: string }> }) {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    redirect("/login");
  }

  const { postId } = await params;

  if (!postId) {
    notFound();
  }

  const post = await db.post.findUnique({
    where: { id: postId },
    include: {
      user: {
        select: { id: true, username: true, name: true, image: true, profile: { select: { isPrivate: true } } }
      },
      media: { orderBy: { order: "asc" } },
      _count: { select: { likes: true, comments: true } },
      likes: { where: { userId: session.user.id }, select: { id: true } },
      saves: { where: { userId: session.user.id }, select: { id: true } },
    }
  });

  if (!post) {
    notFound();
  }

  // Privacy Check
  if (post.user.profile?.isPrivate && session.user.id !== post.userId) {
    const follow = await db.follow.findUnique({
      where: {
        followerId_followingId: {
          followerId: session.user.id,
          followingId: post.userId
        }
      }
    });
    
    if (!follow) {
      return (
        <div className="mx-auto max-w-xl py-16 px-4">
          <div className="text-center p-8 glass-panel rounded-3xl border border-white/10 shadow-3d">
            <h3 className="text-xl font-bold text-white mb-2">This account is private</h3>
            <p className="text-white/60">Follow {post.user.username} to see their photos and videos.</p>
          </div>
        </div>
      );
    }
  }

  // Format post
  const formattedPost = {
    ...post,
    isLikedByMe: post.likes.length > 0,
    isSavedByMe: post.saves.length > 0,
    likes: undefined,
    saves: undefined
  };

  return <PostDetailViewer post={formattedPost} currentUserId={session.user.id} />;
}
