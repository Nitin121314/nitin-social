"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { PostCard } from "@/components/feed/PostCard";
import { fetchFeedPosts } from "@/app/actions/feed";

import { Prisma } from "@prisma/client";

type FeedPostType = Prisma.PostGetPayload<{
  include: {
    user: {
      select: { id: true, username: true, name: true, image: true, profile: { select: { isVerified: true, verificationTier: true } } }
    },
    media: true,
    _count: { select: { likes: true, comments: true } }
  }
}> & { isLikedByMe: boolean; isSavedByMe: boolean };

export function InfiniteFeed({ initialPosts, currentUserId, initialNextCursor }: { 
  initialPosts: FeedPostType[]; 
  currentUserId: string;
  initialNextCursor?: string;
}) {
  const [posts, setPosts] = useState<FeedPostType[]>(initialPosts);
  const [nextCursor, setNextCursor] = useState<string | undefined>(initialNextCursor);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(!!initialNextCursor);
  const loaderRef = useRef<HTMLDivElement>(null);

  const loadMore = useCallback(async () => {
    if (loading || !hasMore || !nextCursor) return;
    
    setLoading(true);
    try {
      const result = await fetchFeedPosts(nextCursor);
      
      // Filter out any duplicates just in case new posts were added while scrolling
      setPosts(prev => {
        const existingIds = new Set(prev.map(p => p.id));
        const newPosts = result.posts.filter(p => !existingIds.has(p.id));
        return [...prev, ...newPosts];
      });
      
      setNextCursor(result.nextCursor);
      setHasMore(!!result.nextCursor);
    } catch (error) {
      console.error("Failed to fetch more posts:", error);
    } finally {
      setLoading(false);
    }
  }, [loading, hasMore, nextCursor]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loading) {
          loadMore();
        }
      },
      { threshold: 0.1, rootMargin: "400px" } // trigger before they reach the bottom
    );

    const currentLoader = loaderRef.current;
    if (currentLoader) {
      observer.observe(currentLoader);
    }

    return () => {
      if (currentLoader) {
        observer.unobserve(currentLoader);
      }
    };
  }, [loadMore, hasMore, loading]);

  if (posts.length === 0) {
    return (
      <div className="text-center py-16 glass-panel mt-10 rounded-3xl mx-4 border border-white/5 shadow-3d">
        <div className="w-16 h-16 mx-auto mb-4 bg-white/5 rounded-full flex items-center justify-center">
          <span className="text-3xl text-white/40">📸</span>
        </div>
        <h3 className="text-xl font-semibold text-white/90 mb-2">No posts yet</h3>
        <p className="text-white/50">When you follow people, their posts will show up here.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 mt-6 px-2 md:px-0">
      {posts.map(post => (
        <PostCard key={post.id} post={post} currentUserId={currentUserId} />
      ))}
      
      {/* Infinite Scroll Loader */}
      <div ref={loaderRef} className="w-full flex flex-col items-center justify-center py-10 mt-4">
        {loading && (
          <div className="flex flex-col items-center gap-4 animate-pulse">
            <div className="w-8 h-8 border-4 border-white/20 border-t-white/80 rounded-full animate-spin"></div>
            <span className="text-white/40 text-sm">Loading more posts...</span>
          </div>
        )}
        {!hasMore && posts.length > 0 && (
          <div className="text-white/30 text-sm italic py-8">
            You&apos;ve reached the end!
          </div>
        )}
      </div>
    </div>
  );
}
