import { db } from "@/server/db/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getHashtagPosts } from "@/server/queries/explore";
import { InfiniteExploreGrid } from "@/components/explore/InfiniteExploreGrid";
import { Hash } from "lucide-react";

export async function generateMetadata({ params }: { params: Promise<{ tag: string }> }) {
  const { tag } = await params;
  return { title: `#${tag}` };
}

export default async function HashtagPage({ params }: { params: Promise<{ tag: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    redirect("/login");
  }

  const { tag } = await params;
  const decodedTag = decodeURIComponent(tag).toLowerCase();

  const posts = await getHashtagPosts(decodedTag, session.user.id, 0, 21);
  const hashtagCount = await db.postHashtag.count({
    where: { hashtag: { name: decodedTag } }
  });

  return (
    <div className="mx-auto max-w-4xl px-2 md:px-4 py-8 pb-32">
      <div className="flex items-center gap-6 mb-10 px-4">
        <div className="w-24 h-24 rounded-full glass-panel border border-white/10 flex items-center justify-center shrink-0 shadow-lg">
          <Hash className="w-12 h-12 text-white/70" />
        </div>
        <div className="flex flex-col">
          <h1 className="text-3xl font-bold text-white tracking-tight">#{decodedTag}</h1>
          <p className="text-white/60 mt-1">
            <span className="font-semibold text-white/90">{hashtagCount}</span> posts
          </p>
        </div>
      </div>

      <InfiniteExploreGrid 
        initialPosts={posts as any} 
        initialHasMore={posts.length === 21} 
        hashtag={decodedTag}
      />
    </div>
  );
}
