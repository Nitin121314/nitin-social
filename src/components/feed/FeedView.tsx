"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { TopHeader } from "@/components/layout/TopHeader";
import { StoryTray } from "@/components/feed/StoryTray";
import { PostCard } from "@/components/feed/PostCard";
import { fetchFeedPosts, type FeedFilterType } from "@/app/actions/feed";
import { Prisma } from "@prisma/client";
import { Users, UserCheck, Globe, Sparkles } from "lucide-react";

export type FeedPostType = Prisma.PostGetPayload<{
  include: {
    user: {
      select: { id: true, username: true, name: true, image: true, profile: { select: { isVerified: true, verificationTier: true } } }
    },
    media: true,
    _count: { select: { likes: true, comments: true } }
  }
}> & { isLikedByMe: boolean; isSavedByMe: boolean };

interface FeedViewProps {
  initialPosts: FeedPostType[];
  initialNextCursor?: string;
  currentUserId: string;
  userStories: any[];
}

export function FeedView({
  initialPosts,
  initialNextCursor,
  currentUserId,
  userStories,
}: FeedViewProps) {
  const [activeFilter, setActiveFilter] = useState<FeedFilterType>("all");
  const [posts, setPosts] = useState<FeedPostType[]>(initialPosts);
  const [nextCursor, setNextCursor] = useState<string | undefined>(initialNextCursor);
  const [loading, setLoading] = useState(false);
  const [switchingFilter, setSwitchingFilter] = useState(false);
  const [hasMore, setHasMore] = useState(!!initialNextCursor);
  const loaderRef = useRef<HTMLDivElement>(null);

  // Switch filter without page reload
  const handleFilterChange = useCallback(async (newFilter: FeedFilterType) => {
    if (newFilter === activeFilter) return;

    setActiveFilter(newFilter);
    setSwitchingFilter(true);
    setLoading(true);

    try {
      const result = await fetchFeedPosts(undefined, newFilter);
      setPosts(result.posts as FeedPostType[]);
      setNextCursor(result.nextCursor);
      setHasMore(!!result.nextCursor);
    } catch (error) {
      console.error("Failed to switch feed filter:", error);
    } finally {
      setSwitchingFilter(false);
      setLoading(false);
    }
  }, [activeFilter]);

  // Infinite scroll loader
  const loadMore = useCallback(async () => {
    if (loading || switchingFilter || !hasMore || !nextCursor) return;

    setLoading(true);
    try {
      const result = await fetchFeedPosts(nextCursor, activeFilter);

      setPosts((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        const newPosts = (result.posts as FeedPostType[]).filter((p) => !existingIds.has(p.id));
        return [...prev, ...newPosts];
      });

      setNextCursor(result.nextCursor);
      setHasMore(!!result.nextCursor);
    } catch (error) {
      console.error("Failed to fetch more posts:", error);
    } finally {
      setLoading(false);
    }
  }, [loading, switchingFilter, hasMore, nextCursor, activeFilter]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loading && !switchingFilter) {
          loadMore();
        }
      },
      { threshold: 0.1, rootMargin: "400px" }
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
  }, [loadMore, hasMore, loading, switchingFilter]);

  return (
    <div className="w-full min-h-screen">
      {/* Top Header with Create (Left), "Nitin" Filter (Center), Notifications (Right) */}
      <TopHeader activeFilter={activeFilter} onFilterChange={handleFilterChange} />

      <div className="mx-auto max-w-xl py-3 sm:py-6 pb-32">
        {/* Story Tray */}
        <StoryTray userStories={userStories} currentUserId={currentUserId} />

        {/* Filter Indicator Banner */}
        <div className="flex items-center justify-between px-3 md:px-0 mt-4 mb-2 text-xs font-medium text-white/50">
          <div className="flex items-center gap-1.5">
            {activeFilter === "all" && (
              <>
                <Globe className="h-3.5 w-3.5 text-zinc-400" />
                <span>Showing: <strong className="text-white/80">All Posts</strong></span>
              </>
            )}
            {activeFilter === "follow" && (
              <>
                <Users className="h-3.5 w-3.5 text-blue-400" />
                <span>Showing: <strong className="text-white/80">Followers&apos; Posts</strong></span>
              </>
            )}
            {activeFilter === "following" && (
              <>
                <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
                <span>Showing: <strong className="text-white/80">Accounts You Follow</strong></span>
              </>
            )}
          </div>
          {switchingFilter && (
            <span className="flex items-center gap-1 text-zinc-400 animate-pulse">
              <Sparkles className="h-3 w-3" />
              Updating feed...
            </span>
          )}
        </div>

        {/* Posts Content */}
        {switchingFilter ? (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <div className="w-8 h-8 border-3 border-white/20 border-t-white/80 rounded-full animate-spin" />
            <span className="text-white/40 text-sm">Loading {activeFilter} feed...</span>
          </div>
        ) : posts.length === 0 ? (
          <div className="text-center py-16 glass-panel mt-6 rounded-3xl mx-3 md:mx-0 border border-white/5 shadow-3d px-6">
            <div className="w-16 h-16 mx-auto mb-4 bg-white/5 rounded-full flex items-center justify-center">
              {activeFilter === "following" && <UserCheck className="h-8 w-8 text-white/40" />}
              {activeFilter === "follow" && <Users className="h-8 w-8 text-white/40" />}
              {activeFilter === "all" && <span className="text-3xl text-white/40">📸</span>}
            </div>
            <h3 className="text-xl font-semibold text-white/90 mb-2">
              {activeFilter === "following"
                ? "No posts from following yet"
                : activeFilter === "follow"
                ? "No posts from followers yet"
                : "No posts yet"}
            </h3>
            <p className="text-white/50 text-sm max-w-sm mx-auto">
              {activeFilter === "following"
                ? "When you follow accounts, their latest posts will appear here in chronological order."
                : activeFilter === "follow"
                ? "Posts from accounts that follow you will show up here."
                : "When you or other users share posts, they will show up here."}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-6 mt-4 px-2 md:px-0">
            {posts.map((post) => (
              <PostCard key={post.id} post={post} currentUserId={currentUserId} />
            ))}

            {/* Infinite Scroll Loader / End Indicator */}
            <div ref={loaderRef} className="w-full flex flex-col items-center justify-center py-8">
              {loading && !switchingFilter && (
                <div className="flex flex-col items-center gap-3 animate-pulse">
                  <div className="w-7 h-7 border-3 border-white/20 border-t-white/80 rounded-full animate-spin" />
                  <span className="text-white/40 text-xs">Loading more posts...</span>
                </div>
              )}
              {!hasMore && posts.length > 0 && (
                <div className="text-white/30 text-xs italic py-6">
                  You&apos;ve caught up with all posts!
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
