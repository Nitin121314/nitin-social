"use client";

import { useState } from "react";
import Image from "next/image";
import { formatDistanceToNow } from "date-fns";
import { Heart, MessageCircle, User, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { toggleReelLikeAction } from "@/app/actions/reels";
import { VideoPreview } from "@/components/profile/VideoPreview";

export type ActivityType = "LIKE_POST" | "LIKE_REEL" | "LIKE_STORY" | "COMMENT" | "ACCOUNT";

export interface ActivityItem {
  id: string;
  type: ActivityType;
  createdAt: Date;
  contentId?: string;
  mediaUrl?: string | null;
  mediaType?: string | null;
  text?: string | null;
}

export function ActivityClientUI({ initialActivities }: { initialActivities: ActivityItem[] }) {
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | "likes" | "comments" | "account">("all");
  const [activities, setActivities] = useState<ActivityItem[]>(initialActivities);
  const [isProcessing, setIsProcessing] = useState<string | null>(null);

  const filtered = activities.filter(a => {
    if (filter === "all") return true;
    if (filter === "likes") return a.type.startsWith("LIKE_");
    if (filter === "comments") return a.type === "COMMENT";
    if (filter === "account") return a.type === "ACCOUNT";
    return true;
  });

  const handleUnlike = async (type: ActivityType, contentId: string, activityId: string) => {
    if (!confirm("Are you sure you want to unlike this?")) return;
    
    setIsProcessing(activityId);
    try {
      if (type === "LIKE_POST") {
        const res = await fetch(`/api/posts/${contentId}/like`, { method: "DELETE" });
        if (!res.ok) throw new Error("Failed to unlike post");
      } else if (type === "LIKE_REEL") {
        const result = await toggleReelLikeAction(contentId) as any;
        if (result?.error) throw new Error(result.error);
      } else if (type === "LIKE_STORY") {
        const res = await fetch(`/api/stories/${contentId}/like`, { method: "POST" });
        if (!res.ok) throw new Error("Failed to unlike story");
      }
      
      setActivities(prev => prev.filter(a => a.id !== activityId));
      router.refresh();
    } catch (err) {
      console.error(err);
      alert("Failed to unlike.");
    } finally {
      setIsProcessing(null);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!confirm("Are you sure you want to delete this comment?")) return;
    
    setIsProcessing(commentId);
    try {
      const res = await fetch(`/api/comments/${commentId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete comment");
      setActivities(prev => prev.filter(a => a.id !== commentId));
      router.refresh();
    } catch (err) {
      console.error(err);
      alert("Failed to delete comment.");
    } finally {
      setIsProcessing(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
        {(["all", "likes", "comments", "account"] as const).map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-4 py-2 rounded-full text-sm font-semibold transition-colors whitespace-nowrap ${
              filter === f ? "bg-white text-black" : "bg-white/10 text-white hover:bg-white/20"
            }`}
          >
            {f.charAt(0).toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="text-center py-12 glass-panel rounded-xl border border-white/5">
          <p className="text-white/60">No activity found.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filtered.map(item => {
            const isDeleting = isProcessing === item.id;

            return (
              <div 
                key={item.id} 
                className={`flex items-start md:items-center gap-4 p-4 glass-panel rounded-xl border border-white/5 transition-opacity ${isDeleting ? "opacity-50 pointer-events-none" : ""}`}
              >
                <div className="mt-1 md:mt-0 flex-shrink-0">
                  {item.type.startsWith("LIKE_") ? (
                    <div className="p-2 bg-red-500/20 rounded-full">
                      <Heart className="w-5 h-5 text-red-500 fill-red-500" />
                    </div>
                  ) : item.type === "COMMENT" ? (
                    <div className="p-2 bg-blue-500/20 rounded-full">
                      <MessageCircle className="w-5 h-5 text-blue-500 fill-blue-500" />
                    </div>
                  ) : (
                    <div className="p-2 bg-green-500/20 rounded-full">
                      <User className="w-5 h-5 text-green-500 fill-green-500" />
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-white text-sm md:text-base font-medium">
                    {item.type === "LIKE_POST" && "You liked a post."}
                    {item.type === "LIKE_REEL" && "You liked a reel."}
                    {item.type === "LIKE_STORY" && "You liked a story."}
                    {item.type === "COMMENT" && "You commented on a post or reel."}
                    {item.type === "ACCOUNT" && "You created your account."}
                  </p>
                  
                  {item.type === "COMMENT" && item.text && (
                    <p className="text-white/80 text-sm mt-1 border-l-2 border-white/20 pl-2 italic truncate">
                      {item.text}
                    </p>
                  )}
                  
                  <p className="text-white/50 text-xs mt-1">
                    {formatDistanceToNow(new Date(item.createdAt), { addSuffix: true })}
                  </p>
                </div>

                {item.mediaUrl && (
                  <div className="flex-shrink-0 w-12 h-12 md:w-14 md:h-14 relative rounded-md overflow-hidden bg-white/5 border border-white/10">
                    {item.mediaType?.includes("video") ? (
                       <VideoPreview src={item.mediaUrl} />
                    ) : (
                      <Image 
                        src={item.mediaUrl} 
                        alt="Media thumbnail" 
                        fill 
                        className="object-cover"
                        sizes="56px"
                      />
                    )}
                  </div>
                )}

                {(item.type.startsWith("LIKE_") || item.type === "COMMENT") && (
                  <button
                    onClick={() => {
                      if (item.type === "COMMENT") {
                        handleDeleteComment(item.id);
                      } else if (item.contentId) {
                        handleUnlike(item.type, item.contentId, item.id);
                      }
                    }}
                    className="flex-shrink-0 p-2 text-white/40 hover:text-red-400 hover:bg-white/5 rounded-full transition-colors ml-2"
                    title={item.type === "COMMENT" ? "Delete Comment" : "Unlike"}
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
