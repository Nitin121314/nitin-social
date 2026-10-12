"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Bookmark, Film, Heart, MessageCircle } from "lucide-react";
import { VideoPreview } from "./VideoPreview";
import { useRouter } from "next/navigation";

interface SavedPost {
  post: {
    id: string;
    caption: string | null;
    media: { url: string; type: string }[];
  }
}

interface SavedReel {
  reel: {
    id: string;
    videoUrl: string;
    _count: { likes: number; comments: number };
  }
}

export function SavedTabContent({
  savedPosts: initialPosts,
  savedReels: initialReels,
}: {
  savedPosts: SavedPost[];
  savedReels: SavedReel[];
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | "posts" | "reels">("all");
  const [posts, setPosts] = useState(initialPosts);
  const [reels, setReels] = useState(initialReels);

  const isEmpty = posts.length === 0 && reels.length === 0;

  const handleUnsavePost = async (e: React.MouseEvent, postId: string) => {
    e.preventDefault(); // prevent navigation
    e.stopPropagation();
    
    // Optimistic update
    setPosts(prev => prev.filter(p => p.post.id !== postId));
    
    // Server request
    try {
      await fetch(`/api/posts/${postId}/save`, { method: "DELETE" });
      router.refresh();
    } catch (err) {
      console.error(err);
    }
  };

  const handleUnsaveReel = async (e: React.MouseEvent, reelId: string) => {
    e.preventDefault();
    e.stopPropagation();

    // Optimistic update
    setReels(prev => prev.filter(r => r.reel.id !== reelId));

    try {
      const { toggleReelSaveAction } = await import("@/app/actions/reels");
      await toggleReelSaveAction(reelId);
      router.refresh();
    } catch (err) {
      console.error(err);
    }
  };

  if (isEmpty) {
    return (
      <div className="py-24 text-center glass-panel rounded-3xl border border-white/5 px-8">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border border-white/20 bg-white/5 mb-6">
          <Bookmark className="h-10 w-10 text-white/50" />
        </div>
        <h2 className="text-2xl font-bold text-white mb-3">Nothing saved yet</h2>
        <p className="text-white/60 max-w-xs mx-auto">
          Save posts and reels you want to come back to later. Only you can see what you&apos;ve saved.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex justify-center gap-4">
        <button
          onClick={() => setFilter("all")}
          className={`px-4 py-2 rounded-full font-semibold transition-colors ${
            filter === "all" ? "bg-white text-black" : "bg-white/10 text-white hover:bg-white/20"
          }`}
        >
          All
        </button>
        <button
          onClick={() => setFilter("posts")}
          className={`px-4 py-2 rounded-full font-semibold transition-colors ${
            filter === "posts" ? "bg-white text-black" : "bg-white/10 text-white hover:bg-white/20"
          }`}
        >
          Posts
        </button>
        <button
          onClick={() => setFilter("reels")}
          className={`px-4 py-2 rounded-full font-semibold transition-colors ${
            filter === "reels" ? "bg-white text-black" : "bg-white/10 text-white hover:bg-white/20"
          }`}
        >
          Reels
        </button>
      </div>

      {(filter === "posts" && posts.length === 0) && (
        <p className="text-center text-white/60 py-10">No saved posts yet</p>
      )}

      {(filter === "reels" && reels.length === 0) && (
        <p className="text-center text-white/60 py-10">No saved reels yet</p>
      )}

      <div className="grid grid-cols-3 gap-1 md:gap-2">
        {(filter === "all" || filter === "posts") &&
          posts.map(({ post }) => {
            const thumb = post.media[0];
            return (
              <Link key={post.id} href={`/post/${post.id}`} className="relative aspect-square group overflow-hidden rounded-sm bg-black border border-white/5">
                {thumb ? (
                  <Image
                    src={thumb.url}
                    alt="Saved post"
                    fill
                    className="object-cover transition-transform duration-300 group-hover:scale-105"
                    sizes="(max-width:768px) 33vw, 20vw"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-blue-500/20 to-purple-600/20 flex items-center justify-center p-2 text-center overflow-hidden">
                    <p className="text-white/80 text-[10px] md:text-xs font-medium leading-tight line-clamp-4">
                      {post.caption || "Text Post"}
                    </p>
                  </div>
                )}
                <button 
                  onClick={(e) => handleUnsavePost(e, post.id)}
                  className="absolute top-2 right-2 p-1.5 bg-black/50 hover:bg-black/80 rounded-full text-white z-10 transition-colors"
                >
                  <Bookmark className="w-4 h-4 fill-white" />
                </button>
              </Link>
            );
          })}

        {(filter === "all" || filter === "reels") &&
          reels.map(({ reel }) => (
            <Link key={reel.id} href={`/reels?id=${reel.id}`} className="relative aspect-[9/16] group overflow-hidden rounded-sm bg-black border border-white/5">
              <div className="absolute top-2 right-2 z-10 flex gap-2">
                <div className="p-1.5 bg-black/50 rounded-full">
                  <Film className="w-4 h-4 text-white" />
                </div>
                <button 
                  onClick={(e) => handleUnsaveReel(e, reel.id)}
                  className="p-1.5 bg-black/50 hover:bg-black/80 rounded-full text-white transition-colors"
                >
                  <Bookmark className="w-4 h-4 fill-white" />
                </button>
              </div>
              <VideoPreview src={reel.videoUrl} />
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2 pointer-events-none">
                <div className="flex gap-4">
                  <span className="text-white text-sm font-bold flex items-center gap-1">
                    <Heart className="w-4 h-4 fill-white" /> {reel._count.likes}
                  </span>
                  <span className="text-white text-sm font-bold flex items-center gap-1">
                    <MessageCircle className="w-4 h-4 fill-white" /> {reel._count.comments}
                  </span>
                </div>
              </div>
            </Link>
          ))}
      </div>
    </div>
  );
}
