import { db } from "@/server/db/prisma";
import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { PostDetailViewer } from "@/components/post/PostDetailViewer";
import { canAccessAuthorContent } from "@/server/privacy";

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

  // Privacy & Block Check (requires ACCEPTED follow if private, and no bidirectional block)
  const access = await canAccessAuthorContent(
    session.user.id,
    post.userId,
    Boolean(post.user.profile?.isPrivate)
  );

  if (!access.allowed) {
    return (
      <div className="mx-auto max-w-xl py-16 px-4">
        <div className="text-center p-8 glass-panel rounded-3xl border border-white/10 shadow-3d">
          <h3 className="text-xl font-bold text-white mb-2">
            {access.reason === "blocked" ? "Post unavailable" : "This account is private"}
          </h3>
          <p className="text-white/60">
            {access.reason === "blocked"
              ? "You do not have permission to view this post."
              : `Follow ${post.user.username} to see their photos and videos.`}
          </p>
        </div>
      </div>
    );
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
