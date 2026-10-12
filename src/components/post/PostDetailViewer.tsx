"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ReportDialog } from "@/components/modals/ReportDialog";
import {
  Heart, MessageCircle, Send, Bookmark, MoreHorizontal,
  Trash2, AlertCircle, ArrowLeft, ArrowRight, X, Loader2,
  ChevronLeft, ChevronRight, Link2
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { motion, AnimatePresence } from "framer-motion";

// ─── Types ────────────────────────────────────────────────────────────────────

type MediaItem = { url: string; type: string };

type CommentUser = { id: string; username: string; image: string | null };

type Comment = {
  id: string;
  content: string;
  createdAt: string;
  user: CommentUser;
  _count: { likes: number; replies: number };
  replies?: Comment[];
};

export interface PostDetailViewerProps {
  post: {
    id: string;
    caption: string | null;
    createdAt: Date | string;
    location: string | null;
    hideLikeCount: boolean;
    disableComments: boolean;
    user: {
      id: string;
      username: string | null;
      name: string | null;
      image: string | null;
    };
    media: MediaItem[];
    _count: { likes: number; comments: number };
    isLikedByMe: boolean;
    isSavedByMe: boolean;
  };
  currentUserId: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function timeAgo(date: Date | string) {
  const d = typeof date === "string" ? new Date(date) : date;
  return formatDistanceToNow(d, { addSuffix: true });
}

function CaptionText({ caption }: { caption: string }) {
  return (
    <span className="text-white/80">
      {caption.split(/(#[a-zA-Z0-9_]+)/g).map((part, i) =>
        part.startsWith("#") ? (
          <Link
            key={i}
            href={`/explore/tags/${part.slice(1).toLowerCase()}`}
            className="text-blue-400 hover:text-blue-300 transition-colors"
          >
            {part}
          </Link>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </span>
  );
}

// ─── Comment Item ─────────────────────────────────────────────────────────────

function CommentItem({
  comment,
  currentUserId,
  postAuthorId,
  isReply,
  onReply,
  onDelete,
  onLike,
}: {
  comment: Comment;
  currentUserId: string;
  postAuthorId: string;
  isReply?: boolean;
  onReply: (id: string, username: string) => void;
  onDelete: (id: string) => void;
  onLike: (id: string) => void;
}) {
  const canDelete = currentUserId === comment.user.id || currentUserId === postAuthorId;

  return (
    <div className={`flex gap-2.5 group ${isReply ? "ml-9 mt-2" : "mt-4"}`}>
      <Link href={`/${comment.user.username}`} className="shrink-0 mt-0.5">
        <Avatar className={`${isReply ? "h-6 w-6" : "h-8 w-8"} border border-white/10`}>
          <AvatarImage src={comment.user.image || ""} />
          <AvatarFallback className="bg-zinc-800 text-white text-xs font-bold">
            {comment.user.username[0]?.toUpperCase()}
          </AvatarFallback>
        </Avatar>
      </Link>

      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-2 flex-wrap">
          <Link href={`/${comment.user.username}`} className="font-semibold text-sm text-white hover:text-blue-400 transition-colors shrink-0">
            {comment.user.username}
          </Link>
          <p className="text-sm text-white/80 whitespace-pre-wrap break-words">{comment.content}</p>
        </div>
        <div className="flex items-center gap-3 mt-1">
          <span className="text-xs text-white/40">{timeAgo(comment.createdAt)}</span>
          {comment._count.likes > 0 && (
            <span className="text-xs text-white/40">{comment._count.likes} likes</span>
          )}
          {!isReply && (
            <button
              onClick={() => onReply(comment.id, comment.user.username)}
              className="text-xs font-semibold text-white/40 hover:text-white/80 transition-colors"
            >
              Reply
            </button>
          )}
          {canDelete && (
            <button
              onClick={() => onDelete(comment.id)}
              className="text-xs text-red-500/0 group-hover:text-red-500/60 hover:!text-red-500 transition-colors"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
        </div>

        {comment.replies && comment.replies.length > 0 && (
          <div>
            {comment.replies.map((r) => (
              <CommentItem
                key={r.id}
                comment={r}
                currentUserId={currentUserId}
                postAuthorId={postAuthorId}
                isReply
                onReply={onReply}
                onDelete={onDelete}
                onLike={onLike}
              />
            ))}
          </div>
        )}
      </div>

      <button
        onClick={() => onLike(comment.id)}
        className="shrink-0 text-white/30 hover:text-pink-500 transition-colors mt-1"
      >
        <Heart className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function PostDetailViewer({ post, currentUserId }: PostDetailViewerProps) {
  const router = useRouter();

  // Media carousel
  const [mediaIndex, setMediaIndex] = useState(0);

  // Actions
  const [liked, setLiked] = useState(post.isLikedByMe);
  const [likesCount, setLikesCount] = useState(post._count.likes);
  const [saved, setSaved] = useState(post.isSavedByMe);
  const [heartAnim, setHeartAnim] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  // Comments
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [commentsError, setCommentsError] = useState(false);
  const [newComment, setNewComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [replyTo, setReplyTo] = useState<{ id: string; username: string } | null>(null);

  // ── ESC to go back ─────────────────────────────────────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") router.back();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [router]);

  // ── Fetch comments ─────────────────────────────────────────────────────────
  const fetchComments = useCallback(async () => {
    setCommentsError(false);
    try {
      const res = await fetch(`/api/posts/${post.id}/comments`);
      const data = await res.json();
      if (data.success) setComments(data.data);
      else setCommentsError(true);
    } catch {
      setCommentsError(true);
    } finally {
      setCommentsLoading(false);
    }
  }, [post.id]);

  useEffect(() => {
    fetchComments();
  }, [fetchComments]);

  // ── Like ───────────────────────────────────────────────────────────────────
  const handleLike = async () => {
    const next = !liked;
    setLiked(next);
    setLikesCount((c) => (next ? c + 1 : c - 1));
    if (next) {
      setHeartAnim(true);
      setTimeout(() => setHeartAnim(false), 700);
    }
    try {
      await fetch(`/api/posts/${post.id}/like`, { method: next ? "POST" : "DELETE" });
    } catch {
      setLiked(!next);
      setLikesCount((c) => (next ? c - 1 : c + 1));
    }
  };

  // ── Double tap like ────────────────────────────────────────────────────────
  const handleDoubleTap = () => {
    if (!liked) handleLike();
  };

  // ── Save ───────────────────────────────────────────────────────────────────
  const handleSave = async () => {
    const next = !saved;
    setSaved(next);
    try {
      await fetch(`/api/posts/${post.id}/save`, { method: next ? "POST" : "DELETE" });
    } catch {
      setSaved(!next);
    }
  };

  // ── Share (copy link) ──────────────────────────────────────────────────────
  const handleShare = () => {
    const url = `${window.location.origin}/p/${post.id}`;
    navigator.clipboard?.writeText(url).catch(() => {});
  };

  // ── Delete post ────────────────────────────────────────────────────────────
  const handleDeletePost = async () => {
    if (!confirm("Delete this post?")) return;
    const res = await fetch(`/api/posts/${post.id}`, { method: "DELETE" });
    const data = await res.json();
    if (data.success) router.back();
    else alert(data.error || "Failed to delete post");
  };

  // ── Submit comment ─────────────────────────────────────────────────────────
  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || submitting || post.disableComments) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/posts/${post.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: newComment.trim(), parentId: replyTo?.id }),
      });
      const data = await res.json();
      if (data.success) {
        setNewComment("");
        setReplyTo(null);
        fetchComments();
      } else {
        alert(data.error?.message || data.error || "Failed to post comment");
      }
    } catch {
      alert("Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  };

  // ── Delete comment ─────────────────────────────────────────────────────────
  const handleDeleteComment = async (commentId: string) => {
    if (!confirm("Delete this comment?")) return;
    await fetch(`/api/comments/${commentId}`, { method: "DELETE" });
    fetchComments();
  };

  // ── Like comment ───────────────────────────────────────────────────────────
  const handleLikeComment = async (commentId: string) => {
    await fetch(`/api/comments/${commentId}/like`, { method: "POST" });
    fetchComments();
  };

  const displayName = post.user.name ?? post.user.username ?? "User";
  const isOwnPost = currentUserId === post.user.id;
  const hasMultipleMedia = post.media.length > 1;

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-black/95 md:flex md:items-center md:justify-center pb-20 md:pb-0">

      {/* Back button (top-left, always visible) */}
      <button
        onClick={() => router.back()}
        className="fixed top-4 left-4 z-50 p-2 rounded-full bg-black/60 backdrop-blur text-white hover:bg-white/10 transition-colors md:hidden"
        aria-label="Go back"
      >
        <ArrowLeft className="h-5 w-5" />
      </button>

      {/* Desktop close (X) — top right */}
      <button
        onClick={() => router.back()}
        className="fixed top-4 right-4 z-50 p-2 rounded-full bg-black/60 backdrop-blur text-white hover:bg-white/10 transition-colors hidden md:flex"
        aria-label="Close"
      >
        <X className="h-5 w-5" />
      </button>

      {/* Viewer card */}
      <div className="w-full md:max-w-5xl md:mx-auto md:grid md:grid-cols-[1fr_380px] md:min-h-[600px] md:max-h-[90vh] md:rounded-2xl md:overflow-hidden md:border md:border-white/10 md:shadow-2xl bg-zinc-900">

        {/* ── LEFT: Media panel ─────────────────────────────────────────────── */}
        <div
          className="relative bg-black flex items-center justify-center md:rounded-none overflow-hidden"
          style={{ minHeight: "300px" }}
          onDoubleClick={handleDoubleTap}
        >
          {post.media.length === 0 ? (
            // Text-only post
            <div className="flex items-center justify-center w-full h-full min-h-[300px] p-8 bg-gradient-to-br from-blue-500/10 to-purple-600/10">
              <p className="text-xl md:text-2xl font-medium text-white/90 leading-relaxed whitespace-pre-wrap text-center">
                {post.caption}
              </p>
            </div>
          ) : (
            <>
              {/* Current media */}
              {post.media[mediaIndex].type === "IMAGE" ? (
                <div className="relative w-full aspect-square md:aspect-auto md:h-full">
                  <Image
                    src={post.media[mediaIndex].url}
                    alt={post.caption ?? "Post image"}
                    fill
                    className="object-contain"
                    unoptimized
                    priority
                  />
                </div>
              ) : (
                <video
                  src={post.media[mediaIndex].url}
                  controls
                  playsInline
                  className="max-h-full max-w-full object-contain w-full"
                />
              )}

              {/* Carousel controls */}
              {hasMultipleMedia && (
                <>
                  <button
                    onClick={() => setMediaIndex((i) => Math.max(0, i - 1))}
                    disabled={mediaIndex === 0}
                    className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/60 backdrop-blur text-white disabled:opacity-20 hover:bg-black/80 transition-colors"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    onClick={() => setMediaIndex((i) => Math.min(post.media.length - 1, i + 1))}
                    disabled={mediaIndex === post.media.length - 1}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/60 backdrop-blur text-white disabled:opacity-20 hover:bg-black/80 transition-colors"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>

                  {/* Indicator dots */}
                  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5">
                    {post.media.map((_, i) => (
                      <button
                        key={i}
                        onClick={() => setMediaIndex(i)}
                        className={`h-1.5 rounded-full transition-all ${i === mediaIndex ? "w-4 bg-white" : "w-1.5 bg-white/40"}`}
                      />
                    ))}
                  </div>

                  {/* Counter badge */}
                  <div className="absolute top-3 right-3 bg-black/60 backdrop-blur-md px-2 py-0.5 rounded-full text-xs font-semibold text-white">
                    {mediaIndex + 1} / {post.media.length}
                  </div>
                </>
              )}

              {/* Double-tap heart animation */}
              <AnimatePresence>
                {heartAnim && (
                  <motion.div
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: [0, 1.3, 1], opacity: [0, 1, 0] }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.6 }}
                    className="absolute inset-0 flex items-center justify-center pointer-events-none"
                  >
                    <Heart className="h-24 w-24 fill-red-500 text-red-500 drop-shadow-[0_0_20px_rgba(239,68,68,0.6)]" />
                  </motion.div>
                )}
              </AnimatePresence>
            </>
          )}
        </div>

        {/* ── RIGHT: Info + Comments panel ─────────────────────────────────── */}
        <div className="flex flex-col bg-zinc-900 md:border-l md:border-white/10 md:overflow-hidden">

          {/* Header */}
          <div className="flex items-center justify-between p-3 border-b border-white/10 shrink-0">
            <Link href={`/${post.user.username}`} className="flex items-center gap-2.5 group">
              <div className="relative">
                <div className="absolute -inset-0.5 bg-gradient-to-r from-blue-500 to-purple-600 rounded-full opacity-0 group-hover:opacity-100 transition duration-300 blur-sm" />
                <Avatar className="h-9 w-9 relative z-10 border border-white/10">
                  <AvatarImage src={post.user.image || ""} />
                  <AvatarFallback className="bg-zinc-800 text-white text-xs font-bold">
                    {displayName[0]?.toUpperCase()}
                  </AvatarFallback>
                </Avatar>
              </div>
              <div className="flex flex-col">
                <span className="font-semibold text-sm text-white group-hover:text-blue-400 transition-colors leading-tight">
                  {post.user.username}
                </span>
                {post.user.name && post.user.name !== post.user.username && (
                  <span className="text-xs text-white/50 leading-tight">{post.user.name}</span>
                )}
              </div>
            </Link>

            <div className="flex items-center gap-2">
              <span className="text-xs text-white/40">{timeAgo(post.createdAt)}</span>
              <DropdownMenu>
                <DropdownMenuTrigger>
                  <div className="h-8 w-8 flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 rounded-md transition-colors">
                    <MoreHorizontal className="h-5 w-5" />
                  </div>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="bg-zinc-950/95 border-white/10 text-white min-w-[160px]">
                  {isOwnPost ? (
                    <DropdownMenuItem
                      className="text-red-400 hover:text-red-300 hover:bg-red-500/10 cursor-pointer flex items-center gap-2 focus:bg-red-500/10 focus:text-red-300"
                      onClick={handleDeletePost}
                    >
                      <Trash2 className="h-4 w-4" /> Delete post
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem
                      className="text-red-400 hover:text-red-300 hover:bg-red-500/10 cursor-pointer flex items-center gap-2 focus:bg-red-500/10 focus:text-red-300"
                      onClick={() => setReportOpen(true)}
                    >
                      <AlertCircle className="h-4 w-4" /> Report
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    className="cursor-pointer flex items-center gap-2 focus:bg-white/10 focus:text-white"
                    onClick={handleShare}
                  >
                    <Link2 className="h-4 w-4" /> Copy link
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {/* Comments scroll area */}
          <div className="flex-1 overflow-y-auto px-3 py-2 space-y-0 min-h-[160px] md:min-h-0">
            {/* Caption as first "comment" */}
            {post.caption && (
              <div className="flex gap-2.5 mt-4">
                <Link href={`/${post.user.username}`} className="shrink-0">
                  <Avatar className="h-8 w-8 border border-white/10">
                    <AvatarImage src={post.user.image || ""} />
                    <AvatarFallback className="bg-zinc-800 text-white text-xs font-bold">
                      {displayName[0]?.toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                </Link>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap gap-x-2 items-baseline">
                    <Link href={`/${post.user.username}`} className="font-semibold text-sm text-white hover:text-blue-400 transition-colors shrink-0">
                      {post.user.username}
                    </Link>
                    <span className="text-sm text-white/80 whitespace-pre-wrap break-words">
                      <CaptionText caption={post.caption} />
                    </span>
                  </div>
                  <p className="text-xs text-white/40 mt-1">{timeAgo(post.createdAt)}</p>
                </div>
              </div>
            )}

            {/* Comments list */}
            {commentsLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-white/40" />
              </div>
            ) : commentsError ? (
              <div className="text-center py-6">
                <p className="text-white/50 text-sm mb-2">Failed to load comments</p>
                <button onClick={fetchComments} className="text-blue-400 text-sm hover:underline">Try again</button>
              </div>
            ) : comments.length === 0 ? (
              <div className="text-center py-8 text-white/30 text-sm italic">
                No comments yet. Be the first!
              </div>
            ) : (
              comments.map((c) => (
                <CommentItem
                  key={c.id}
                  comment={c}
                  currentUserId={currentUserId}
                  postAuthorId={post.user.id}
                  onReply={(id, username) => setReplyTo({ id, username })}
                  onDelete={handleDeleteComment}
                  onLike={handleLikeComment}
                />
              ))
            )}
          </div>

          {/* Actions bar */}
          <div className="shrink-0 border-t border-white/10 px-3 pt-3 pb-1">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-3">
                <motion.button whileTap={{ scale: 0.8 }} onClick={handleLike}>
                  <Heart className={`h-6 w-6 transition-all ${liked ? "fill-red-500 text-red-500 drop-shadow-[0_0_8px_rgba(239,68,68,0.5)]" : "text-white/80 hover:text-white"}`} />
                </motion.button>
                <motion.button
                  whileTap={{ scale: 0.9 }}
                  className="text-white/80 hover:text-white transition-colors"
                  onClick={() => {
                    const el = document.getElementById("post-comment-input");
                    el?.focus();
                  }}
                >
                  <MessageCircle className="h-6 w-6" />
                </motion.button>
                <motion.button whileTap={{ scale: 0.9 }} onClick={handleShare} className="text-white/80 hover:text-white transition-colors">
                  <Send className="h-6 w-6" />
                </motion.button>
              </div>
              <motion.button whileTap={{ scale: 0.8 }} onClick={handleSave}>
                <Bookmark className={`h-6 w-6 transition-all ${saved ? "fill-white text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.4)]" : "text-white/80 hover:text-white"}`} />
              </motion.button>
            </div>

            {/* Like count */}
            {!post.hideLikeCount && (
              <p className="text-sm font-semibold text-white/90 mb-2">
                {likesCount} {likesCount === 1 ? "like" : "likes"}
              </p>
            )}
          </div>

          {/* Comment input */}
          {!post.disableComments ? (
            <form onSubmit={handleCommentSubmit} className="shrink-0 border-t border-white/10 p-3">
              <AnimatePresence>
                {replyTo && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="flex items-center justify-between bg-white/5 rounded-t-lg px-3 py-1.5 text-xs text-white/60 mb-1"
                  >
                    <span>Replying to <span className="font-semibold text-blue-400">@{replyTo.username}</span></span>
                    <button type="button" onClick={() => setReplyTo(null)} className="hover:text-white">Cancel</button>
                  </motion.div>
                )}
              </AnimatePresence>
              <div className="flex gap-2 items-center">
                <input
                  id="post-comment-input"
                  type="text"
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="Add a comment…"
                  className="flex-1 bg-transparent text-sm text-white placeholder:text-white/40 focus:outline-none"
                  disabled={submitting}
                />
                <button
                  type="submit"
                  disabled={!newComment.trim() || submitting}
                  className="text-blue-400 font-semibold text-sm disabled:opacity-30 hover:text-blue-300 transition-colors shrink-0"
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Post"}
                </button>
              </div>
            </form>
          ) : (
            <div className="shrink-0 border-t border-white/10 p-3 text-center text-white/40 text-sm">
              Comments are disabled for this post.
            </div>
          )}
        </div>
      </div>

      <ReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        entityType="POST"
        entityId={post.id}
        reportedId={post.user.id}
      />
    </div>
  );
}
