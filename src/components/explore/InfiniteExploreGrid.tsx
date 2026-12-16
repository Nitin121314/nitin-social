"use client";

import { useEffect, useState, useCallback } from "react";
import { ExploreGrid } from "./ExploreGrid";
import { fetchExplorePosts, fetchHashtagPostsAction } from "@/app/actions/explore";
import { Loader2 } from "lucide-react";
import { Prisma } from "@prisma/client";

type ExplorePostType = Prisma.PostGetPayload<{
  include: {
    user: {
      select: { id: true, username: true, name: true, image: true, profile: { select: { isVerified: true, verificationTier: true } } }
    },
    media: true,
    _count: { select: { likes: true, comments: true } }
  }
}>;

export function InfiniteExploreGrid({ 
  initialPosts, 
  initialHasMore,
  hashtag 
}: { 
  initialPosts: ExplorePostType[];
  initialHasMore: boolean;
  hashtag?: string;
}) {
  const [posts, setPosts] = useState<ExplorePostType[]>(initialPosts);
  const [page, setPage] = useState(2);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(initialHasMore);

  const loadMore = useCallback(async () => {
    if (loading || !hasMore) return;
    
    setLoading(true);
    try {
      const result = hashtag 
        ? await fetchHashtagPostsAction(hashtag, page)
        : await fetchExplorePosts(page);
      
      setPosts(prev => {
        const existingIds = new Set(prev.map(p => p.id));
        const newPosts = result.posts.filter(p => !existingIds.has(p.id));
        return [...prev, ...newPosts];
      });
      
      setHasMore(result.hasMore);
      setPage(p => p + 1);
    } catch (error) {
      console.error("Failed to fetch more explore posts:", error);
    } finally {
      setLoading(false);
    }
  }, [loading, hasMore, page, hashtag]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loading) {
          loadMore();
        }
      },
      { threshold: 0.1, rootMargin: "400px" }
    );

    const loaderEl = document.getElementById("explore-loader");
    if (loaderEl) observer.observe(loaderEl);

    return () => observer.disconnect();
  }, [loadMore, hasMore, loading]);

  if (posts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-white/50 glass-panel rounded-2xl">
        <span className="text-4xl mb-4">🔍</span>
        <p>No posts found.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <ExploreGrid posts={posts as any} />
      
      {hasMore && (
        <div id="explore-loader" className="flex justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin text-white/50" />
        </div>
      )}

      {!hasMore && posts.length > 0 && (
        <div className="text-center py-10 text-sm text-white/30 font-medium">
          You've reached the end
        </div>
      )}
    </div>
  );
}
