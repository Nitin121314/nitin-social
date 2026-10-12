import { db } from "@/server/db/prisma";
import Link from "next/link";
import { SearchInterface } from "@/components/explore/SearchInterface";
import { InfiniteExploreGrid } from "@/components/explore/InfiniteExploreGrid";
import { getExplorePosts, getTrendingHashtags } from "@/server/queries/explore";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Hash } from "lucide-react";

export const metadata = {
  title: "Explore",
};

export default async function ExplorePage() {
  const session = await getServerSession(authOptions);
  
  if (!session?.user?.id) {
    redirect("/login");
  }

  const [posts, trending] = await Promise.all([
    getExplorePosts(session.user.id, 0, 21),
    getTrendingHashtags(5)
  ]);

  return (
    <div className="mx-auto max-w-4xl px-2 md:px-4 py-8 pb-32">
      <div className="mb-8">
        <SearchInterface />
      </div>

      {trending.length > 0 && (
        <div className="mb-10">
          <h3 className="text-sm font-semibold text-white/50 uppercase tracking-widest mb-4 px-2">Trending</h3>
          <div className="flex gap-3 overflow-x-auto no-scrollbar px-2 pb-2">
            {trending.map((tag) => (
              <Link 
                key={tag.id}
                href={`/explore/tags/${tag.name}`}
                className="glass-panel border border-white/10 rounded-2xl px-5 py-3 flex flex-col min-w-[120px] hover:bg-white/5 transition-colors shrink-0"
              >
                <span className="font-semibold text-white text-base">#{tag.name}</span>
                <span className="text-xs text-white/50 mt-1">{tag._count.posts} {tag._count.posts === 1 ? 'post' : 'posts'}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      <InfiniteExploreGrid 
        initialPosts={posts as any} 
        initialHasMore={posts.length === 21} 
      />
    </div>
  );
}
