"use client";

import { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { GlassCard } from "@/components/ui/glass-card";
import { Heart, MessageCircle, Send, Bookmark, MoreHorizontal, Trash2, AlertCircle } from "lucide-react";
import { VerificationBadge } from "@/components/ui/VerificationBadge";
import Link from "next/link";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ReportDialog } from "@/components/modals/ReportDialog";

interface PostCardProps {
  post: {
    id: string;
    caption: string | null;
    createdAt: Date | string;
    user: {
      id: string;
      username: string | null;
      image: string | null;
      profile?: {
        isVerified?: boolean;
        verificationTier?: string | null;
      } | null;
    };
    media: { url: string; type: string }[];
    _count: {
      likes: number;
      comments: number;
    };
    isLikedByMe: boolean;
    isSavedByMe: boolean;
  };
  currentUserId?: string;
}

export function PostCard({ post, currentUserId }: PostCardProps) {
  const [liked, setLiked] = useState(post.isLikedByMe);
  const [likesCount, setLikesCount] = useState(post._count.likes);
  const [saved, setSaved] = useState(post.isSavedByMe);
  const [isDeleted, setIsDeleted] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const handleLike = async () => {
    const newLiked = !liked;
    setLiked(newLiked);
    setLikesCount((prev) => newLiked ? prev + 1 : prev - 1);

    try {
      await fetch(`/api/posts/${post.id}/like`, { method: newLiked ? "POST" : "DELETE" });
    } catch {
      setLiked(!newLiked);
      setLikesCount((prev) => newLiked ? prev - 1 : prev + 1);
    }
  };

  const handleSave = async () => {
    const newSaved = !saved;
    setSaved(newSaved);

    try {
      await fetch(`/api/posts/${post.id}/save`, { method: newSaved ? "POST" : "DELETE" });
    } catch {
      setSaved(!newSaved);
    }
  };

  const handleDelete = async () => {
    if (!confirm("Are you sure you want to delete this post?")) return;
    
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/posts/${post.id}`, { method: "DELETE" });
      const data = await res.json();
      
      if (data.success) {
        setIsDeleted(true);
      } else {
        alert(data.error || "Failed to delete post");
        setIsDeleting(false);
      }
    } catch {
      alert("An error occurred");
      setIsDeleting(false);
    }
  };

  if (isDeleted) {
    return null;
  }

  // Format date loosely
  const dateObj = typeof post.createdAt === 'string' ? new Date(post.createdAt) : post.createdAt;
  const timeAgo = Math.floor((new Date().getTime() - dateObj.getTime()) / 1000);
  let dateText = "";
  if (timeAgo < 60) dateText = "Just now";
  else if (timeAgo < 3600) dateText = `${Math.floor(timeAgo / 60)}m`;
  else if (timeAgo < 86400) dateText = `${Math.floor(timeAgo / 3600)}h`;
  else dateText = `${Math.floor(timeAgo / 86400)}d`;

  return (
    <GlassCard className={`w-full max-w-lg mx-auto mb-8 relative z-10 overflow-hidden transition-all duration-300 ${isDeleting ? 'opacity-50 scale-95' : ''}`}>
      <div className="flex flex-row items-center justify-between p-4">
        <Link href={`/${post.user.username}`} className="flex items-center gap-3 group">
          <div className="relative">
            <div className="absolute -inset-0.5 bg-gradient-to-r from-blue-500 to-purple-600 rounded-full opacity-0 group-hover:opacity-100 transition duration-300 blur-sm"></div>
            <Avatar className="h-9 w-9 relative z-10 border border-white/10">
              <AvatarImage src={post.user.image || ""} />
              <AvatarFallback>{post.user.username?.[0]?.toUpperCase()}</AvatarFallback>
            </Avatar>
          </div>
          <div className="flex flex-col">
            <span className="font-semibold text-sm hover:text-blue-400 transition-colors flex items-center gap-1">
              {post.user.username}
              <VerificationBadge
                isVerified={post.user.profile?.isVerified}
                verificationTier={post.user.profile?.verificationTier}
                size="sm"
              />
            </span>
          </div>
        </Link>
        
        <div className="flex items-center gap-2">
          <span className="text-xs text-white/40">{dateText}</span>
          <DropdownMenu>
            <DropdownMenuTrigger>
              <div className="h-8 w-8 flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 rounded-md transition-colors">
                <MoreHorizontal className="h-5 w-5" />
              </div>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="glass-panel border-white/10 bg-zinc-950/90 text-white min-w-[150px]">
              {currentUserId === post.user.id ? (
                <DropdownMenuItem 
                  className="text-red-400 hover:text-red-300 hover:bg-red-500/10 cursor-pointer flex items-center gap-2 focus:bg-red-500/10 focus:text-red-300"
                  onClick={handleDelete}
                >
                  <Trash2 className="h-4 w-4" />
                  Delete
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem 
                  className="text-red-400 hover:text-red-300 hover:bg-red-500/10 cursor-pointer flex items-center gap-2 focus:bg-red-500/10 focus:text-red-300"
                  onClick={() => setReportOpen(true)}
                >
                  <AlertCircle className="h-4 w-4" />
                  Report
                </DropdownMenuItem>
              )}
              <DropdownMenuItem className="cursor-pointer focus:bg-white/10 focus:text-white">
                Copy Link
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <ReportDialog 
        open={reportOpen} 
        onOpenChange={setReportOpen} 
        entityType="POST" 
        entityId={post.id}
        reportedId={post.user.id}
      />

      <div className="p-0">
        {post.media.length > 0 ? (
          <div 
            className="relative w-full aspect-square bg-black/50 flex flex-col items-center justify-center overflow-hidden group"
            onDoubleClick={handleLike}
          >
            <div className="flex w-full h-full overflow-x-auto snap-x snap-mandatory scrollbar-hide">
              {post.media.map((m, i) => (
                <div key={i} className="min-w-full h-full snap-center relative flex-shrink-0">
                  {m.type === "IMAGE" ? (
                    <Image src={m.url} alt="Post media" fill className="object-cover" unoptimized />
                  ) : (
                    <video src={m.url} controls className="object-cover w-full h-full" playsInline />
                  )}
                </div>
              ))}
            </div>

            {post.media.length > 1 && (
              <div className="absolute top-3 right-3 bg-black/60 backdrop-blur-md px-2 py-1 rounded-full text-xs font-semibold text-white">
                1 / {post.media.length} 
              </div>
            )}

            {/* Double Tap Like Animation Overlay */}
            <AnimatePresence>
              {liked && (
                <motion.div
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: [0, 1.2, 1], opacity: [0, 1, 0] }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.6, ease: "easeOut" }}
                  className="absolute inset-0 flex items-center justify-center pointer-events-none"
                  key={`heart-${likesCount}`}
                >
                  <Heart className="h-24 w-24 fill-red-500 text-red-500 drop-shadow-[0_0_15px_rgba(239,68,68,0.5)]" />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ) : (
          <div 
            className="relative w-full p-8 min-h-[200px] flex items-center justify-center bg-gradient-to-br from-blue-500/10 to-purple-600/10 text-center"
            onDoubleClick={handleLike}
          >
            {/* Double Tap Like Animation Overlay */}
            <AnimatePresence>
              {liked && (
                <motion.div
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: [0, 1.2, 1], opacity: [0, 1, 0] }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.6, ease: "easeOut" }}
                  className="absolute inset-0 flex items-center justify-center pointer-events-none z-10"
                  key={`heart-${likesCount}`}
                >
                  <Heart className="h-24 w-24 fill-red-500 text-red-500 drop-shadow-[0_0_15px_rgba(239,68,68,0.5)]" />
                </motion.div>
              )}
            </AnimatePresence>
            <p className="text-xl md:text-2xl font-medium text-white/90 leading-relaxed whitespace-pre-wrap">
              {post.caption}
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-col items-start p-4 gap-3 bg-gradient-to-b from-transparent to-black/20">
        <div className="flex items-center justify-between w-full">

          <div className="flex items-center gap-4">
            <motion.button 
              whileTap={{ scale: 0.8 }}
              onClick={handleLike} 
              className="transition-colors"
            >
              <Heart className={`h-6 w-6 transition-all ${liked ? "fill-red-500 text-red-500 drop-shadow-[0_0_8px_rgba(239,68,68,0.5)]" : "text-white/80 hover:text-white"}`} />
            </motion.button>
            <Link href={`/p/${post.id}`}>
              <motion.button whileTap={{ scale: 0.9 }} className="text-white/80 hover:text-white transition-colors">
                <MessageCircle className="h-6 w-6" />
              </motion.button>
            </Link>
            <motion.button whileTap={{ scale: 0.9 }} className="text-white/80 hover:text-white transition-colors">
              <Send className="h-6 w-6" />
            </motion.button>
          </div>
          <motion.button whileTap={{ scale: 0.8 }} onClick={handleSave} className="text-white/80 hover:text-white transition-colors">
            <Bookmark className={`h-6 w-6 transition-all ${saved ? "fill-white drop-shadow-[0_0_8px_rgba(255,255,255,0.5)]" : ""}`} />
          </motion.button>
        </div>

        <div className="text-sm font-semibold text-white/90">
          {likesCount} {likesCount === 1 ? 'like' : 'likes'}
        </div>

        {post.caption && (
          <div className="text-sm text-white/90 w-full break-words">
            <Link href={`/${post.user.username}`} className="font-semibold mr-2 hover:text-blue-400 transition-colors inline-flex items-center gap-1 align-baseline">
              <span>{post.user.username}</span>
              <VerificationBadge
                isVerified={post.user.profile?.isVerified}
                verificationTier={post.user.profile?.verificationTier}
                size="xs"
              />
            </Link>
            <span className="text-white/70">
              {post.caption.split(/(#[a-zA-Z0-9_]+)/g).map((part, i) => {
                if (part.startsWith("#")) {
                  return (
                    <Link key={i} href={`/explore/tags/${part.slice(1).toLowerCase()}`} className="text-blue-400 hover:text-blue-300 transition-colors">
                      {part}
                    </Link>
                  );
                }
                return <span key={i}>{part}</span>;
              })}
            </span>
          </div>
        )}

        {post._count.comments > 0 && (
          <Link href={`/p/${post.id}`} className="text-sm text-white/50 cursor-pointer hover:text-white/80 transition-colors">
            View all {post._count.comments} comments
          </Link>
        )}
      </div>
    </GlassCard>
  );
}
