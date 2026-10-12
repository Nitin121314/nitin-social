"use client";

import { useState, useEffect } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Heart, Trash2, MessageCircle } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { motion, AnimatePresence } from "framer-motion";

type CommentType = {
  id: string;
  content: string;
  createdAt: string;
  user: {
    id: string;
    username: string;
    image: string | null;
  };
  _count: { likes: number; replies: number };
  replies?: CommentType[];
};

export function ReelComments({ 
  reelId, 
  disableComments, 
  currentUserId, 
  reelAuthorId 
}: { 
  reelId: string; 
  disableComments: boolean; 
  currentUserId: string; 
  reelAuthorId: string;
}) {
  const [comments, setComments] = useState<CommentType[]>([]);
  const [loading, setLoading] = useState(true);
  const [newComment, setNewComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [replyTo, setReplyTo] = useState<{ id: string, username: string } | null>(null);

  const fetchComments = async () => {
    try {
      const res = await fetch(`/api/reels/${reelId}/comments`);
      const data = await res.json();
      if (data.success) {
        setComments(data.data);
      }
    } catch (error) {
      console.error("Failed to fetch comments", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchComments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reelId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || disableComments) return;

    setSubmitting(true);
    try {
      const res = await fetch(`/api/reels/${reelId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          content: newComment.trim(),
          parentId: replyTo?.id
        })
      });

      const data = await res.json();
      if (data.success) {
        setNewComment("");
        setReplyTo(null);
        fetchComments();
      }
    } catch (error) {
      console.error("Failed to post comment", error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    if (!confirm("Delete this comment?")) return;
    try {
      await fetch(`/api/comments/${commentId}`, { method: "DELETE" });
      fetchComments();
    } catch (error) {
      console.error("Failed to delete comment", error);
    }
  };

  const handleLike = async (commentId: string) => {
    try {
      await fetch(`/api/comments/${commentId}/like`, { method: "POST" });
      fetchComments();
    } catch (error) {
      console.error("Failed to toggle like", error);
    }
  };

  const CommentItem = ({ comment, isReply = false }: { comment: CommentType, isReply?: boolean }) => {
    const canDelete = currentUserId === comment.user.id || currentUserId === reelAuthorId;
    // To fully support, api needs to return likes list
    const isLikedByMe = false;

    return (
      <div className={`flex gap-3 group ${isReply ? "mt-3 ml-8" : "mt-6"}`}>
        <Link href={`/${comment.user.username}`}>
          <Avatar className={`${isReply ? "h-6 w-6" : "h-8 w-8"} border border-white/10`}>
            <AvatarImage src={comment.user.image || ""} />
            <AvatarFallback>{comment.user.username[0]?.toUpperCase()}</AvatarFallback>
          </Avatar>
        </Link>
        
        <div className="flex-1">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Link href={`/${comment.user.username}`} className="font-semibold text-sm hover:text-blue-400 transition-colors">
                {comment.user.username}
              </Link>
              <span className="text-xs text-white/40">
                {formatDistanceToNow(new Date(comment.createdAt), { addSuffix: true })}
              </span>
            </div>
          </div>
          
          <p className="text-sm text-white/90 mt-1 whitespace-pre-wrap">{comment.content}</p>
          
          <div className="flex items-center gap-4 mt-2">
            {!disableComments && !isReply && (
              <button 
                onClick={() => setReplyTo({ id: comment.id, username: comment.user.username })}
                className="text-xs font-semibold text-white/40 hover:text-white/80 transition-colors"
              >
                Reply
              </button>
            )}
            
            <button 
              onClick={() => handleLike(comment.id)}
              className="flex items-center gap-1 text-xs text-white/40 hover:text-pink-500 transition-colors"
            >
              <Heart className={`h-3 w-3 ${isLikedByMe ? "fill-pink-500 text-pink-500" : ""}`} />
              {comment._count.likes > 0 && <span>{comment._count.likes}</span>}
            </button>

            {canDelete && (
              <button 
                onClick={() => handleDelete(comment.id)}
                className="text-xs text-red-500/0 group-hover:text-red-500/70 hover:!text-red-500 transition-colors"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            )}
          </div>

          {/* Render Replies */}
          {comment.replies && comment.replies.length > 0 && (
            <div className="mt-2">
              {comment.replies.map(reply => (
                <CommentItem key={reply.id} comment={reply} isReply />
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full w-full max-w-lg mx-auto min-h-0">
      {/* Scrollable Comments List */}
      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-4 md:px-6 pb-4">
        <div className="flex items-center gap-2 mb-4 hidden">
          <MessageCircle className="h-5 w-5 text-white/70" />
          <h3 className="text-lg font-semibold text-white/90">Comments</h3>
        </div>

        {loading ? (
          <div className="flex flex-col gap-6 animate-pulse mt-4">
            {[1, 2, 3].map(i => (
              <div key={i} className="flex gap-3">
                <div className="h-8 w-8 rounded-full bg-white/10"></div>
                <div className="flex-1 space-y-2">
                  <div className="h-4 bg-white/10 rounded w-1/4"></div>
                  <div className="h-3 bg-white/10 rounded w-3/4"></div>
                </div>
              </div>
            ))}
          </div>
        ) : comments.length === 0 ? (
          <div className="text-center py-8 text-white/40 text-sm italic">
            No comments yet. Be the first to comment!
          </div>
        ) : (
          <div className="flex flex-col pb-4">
            {comments.map(comment => (
              <CommentItem key={comment.id} comment={comment} />
            ))}
          </div>
        )}
      </div>

      {/* Sticky Composer at Bottom */}
      <div className="flex-shrink-0 bg-zinc-950 pt-3 pb-4 px-4 md:px-6 border-t border-white/10 w-full">
        {!disableComments ? (
          <form onSubmit={handleSubmit}>
            <AnimatePresence>
              {replyTo && (
                <motion.div 
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="flex items-center justify-between bg-white/5 px-3 py-2 rounded-t-xl text-xs text-white/60 mb-0"
                >
                  <span>Replying to <span className="font-semibold text-blue-400">@{replyTo.username}</span></span>
                  <button type="button" onClick={() => setReplyTo(null)} className="hover:text-white p-1">Cancel</button>
                </motion.div>
              )}
            </AnimatePresence>
            <div className="flex gap-3">
              <Textarea
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder="Add a comment..."
                className={`resize-none min-h-[44px] max-h-[120px] bg-white/5 border-white/10 text-white placeholder-white/40 focus-visible:ring-1 focus-visible:ring-blue-500 ${replyTo ? 'rounded-b-xl rounded-t-none border-t-0' : 'rounded-xl'}`}
                rows={1}
              />
              <Button 
                type="submit" 
                disabled={!newComment.trim() || submitting}
                className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl px-6 h-auto self-stretch min-h-[44px]"
              >
                {submitting ? "..." : "Post"}
              </Button>
            </div>
          </form>
        ) : (
          <div className="bg-white/5 border border-white/10 rounded-xl p-4 text-center text-white/50 text-sm">
            Comments are disabled for this post.
          </div>
        )}
      </div>
    </div>
  );
}
