"use client";

import { useState, useEffect, useRef } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { formatDistanceToNow } from "date-fns";
import { ChevronLeft, ChevronRight, X, Trash2, Loader2, Heart, Send, Eye, MessageCircle, VolumeX, Volume2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

interface Story {
  id: string;
  mediaUrl: string;
  type: string;
  createdAt: string;
  expiresAt: string;
  isSeen: boolean;
  isLiked?: boolean;
  originalAudioMuted?: boolean;
  originalVolume?: number;
  musicMuted?: boolean;
  musicVolume?: number;
  audioTrackId?: string | null;
}

interface UserStories {
  user: {
    id: string;
    username: string;
    image: string | null;
  };
  stories: Story[];
  hasUnseen: boolean;
}

export function StoryViewer({ 
  userStories, 
  initialUserIndex, 
  currentUserId,
  onClose 
}: { 
  userStories: UserStories[];
  initialUserIndex: number;
  currentUserId: string;
  onClose: () => void;
}) {
  const [userIndex, setUserIndex] = useState(initialUserIndex);
  const [storyIndex, setStoryIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [loading, setLoading] = useState(true);
  const [videoDuration, setVideoDuration] = useState(5000);
  const [globalMuted, setGlobalMuted] = useState(true);

  useEffect(() => {
    const pref = localStorage.getItem("story-sound-pref");
    if (pref === "sound-on") {
      setGlobalMuted(false);
    }
  }, []);
  
  const [replyText, setReplyText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isLiked, setIsLiked] = useState(false); // Can be initialized from API if we pass down liked status
  const [showViewers, setShowViewers] = useState(false);
  const [viewers, setViewers] = useState<any[]>([]);

  const videoRef = useRef<HTMLVideoElement>(null);

  const currentUser = userStories[userIndex];
  const currentStory = currentUser?.stories[storyIndex];
  const isOwner = currentUser?.user.id === currentUserId;

  const duration = currentStory?.type === "VIDEO" ? videoDuration : 5000;

  useEffect(() => {
    // Reset state on story change
    setProgress(0);
    setLoading(true);
    setIsPaused(false);
    setReplyText("");
    setShowViewers(false);
    
    if (currentStory) {
      setIsLiked(currentStory.isLiked || false);
      if (!currentStory.isSeen && !isOwner) {
        // Record view
        fetch(`/api/stories/${currentStory.id}/view`, { method: "POST" }).catch(console.error);
      }
      if (isOwner) {
        fetchViewers(currentStory.id);
        const interval = setInterval(() => fetchViewers(currentStory.id), 5000);
        return () => clearInterval(interval);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userIndex, storyIndex, currentStory?.id]);

  const fetchViewers = async (id: string) => {
    try {
      const res = await fetch(`/api/stories/${id}/viewers`);
      const data = await res.json();
      if (data.success) setViewers(data.data);
    } catch (e) {
      console.error(e);
    }
  };

  const handleLike = async () => {
    if (!currentStory) return;
    setIsLiked(!isLiked); // Optimistic UI
    try {
      await fetch(`/api/stories/${currentStory.id}/like`, { method: "POST" });
    } catch (e) {
      console.error(e);
      setIsLiked(!isLiked); // Revert
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentStory || !replyText.trim() || isSending) return;
    
    setIsSending(true);
    try {
      const res = await fetch(`/api/stories/${currentStory.id}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: replyText })
      });
      const data = await res.json();
      if (data.success) {
        toast.success("Reply sent!");
        setReplyText("");
      } else {
        toast.error(data.error || "Failed to send reply");
      }
    } catch (e) {
      console.error(e);
      toast.error("Failed to send reply");
    } finally {
      setIsSending(false);
    }
  };

  const handleNext = () => {
    if (storyIndex < currentUser.stories.length - 1) {
      setStoryIndex(s => s + 1);
    } else if (userIndex < userStories.length - 1) {
      setUserIndex(u => u + 1);
      setStoryIndex(0);
    } else {
      onClose();
    }
  };

  useEffect(() => {
    if (isPaused || loading || !currentStory) return;

    const startTime = Date.now();
    let rAF: number;

    const updateProgress = () => {
      const elapsed = Date.now() - startTime;
      const newProgress = (elapsed / duration) * 100;
      
      if (newProgress >= 100) {
        handleNext();
      } else {
        setProgress(newProgress);
        rAF = requestAnimationFrame(updateProgress);
      }
    };

    rAF = requestAnimationFrame(updateProgress);

    return () => cancelAnimationFrame(rAF);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPaused, loading, duration, currentStory?.id]);

  const handlePrev = () => {
    if (storyIndex > 0) {
      setStoryIndex(s => s - 1);
    } else if (userIndex > 0) {
      setUserIndex(u => u - 1);
      setStoryIndex(userStories[userIndex - 1].stories.length - 1);
    } else {
      // Just restart current story
      setProgress(0);
      if (videoRef.current) {
        videoRef.current.currentTime = 0;
      }
    }
  };

  const handleDelete = async () => {
    if (!confirm("Delete this story?")) return;
    setIsPaused(true);
    try {
      const res = await fetch(`/api/stories/${currentStory.id}`, { method: "DELETE" });
      if (res.ok) {
        window.location.reload();
      } else {
        alert("Failed to delete story.");
        setIsPaused(false);
      }
    } catch {
      setIsPaused(false);
    }
  };

  // Lock body and html scroll to prevent page scroll while story is open
  useEffect(() => {
    const originalBodyOverflow = document.body.style.overflow;
    const originalHtmlOverflow = document.documentElement.style.overflow;
    
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    
    return () => {
      document.body.style.overflow = originalBodyOverflow;
      document.documentElement.style.overflow = originalHtmlOverflow;
    };
  }, []);

  if (!currentUser || !currentStory) return null;

  return (
    <div className="w-full h-full flex flex-col relative text-white select-none bg-black sm:bg-transparent overflow-hidden">
      
      {/* Desktop External Navigation (Left) */}
      <div 
        className="hidden sm:flex absolute inset-y-0 left-0 w-[calc(50%-220px)] items-center justify-center cursor-pointer opacity-0 hover:opacity-100 transition-opacity z-10 group"
        onClick={(e) => { e.stopPropagation(); handlePrev(); }}
      >
        <div className="bg-white/10 p-4 rounded-full backdrop-blur-md group-hover:bg-white/20 transition-colors">
          <ChevronLeft className="w-8 h-8 text-white" />
        </div>
      </div>
      
      {/* Desktop External Navigation (Right) */}
      <div 
        className="hidden sm:flex absolute inset-y-0 right-0 w-[calc(50%-220px)] items-center justify-center cursor-pointer opacity-0 hover:opacity-100 transition-opacity z-10 group"
        onClick={(e) => { e.stopPropagation(); handleNext(); }}
      >
        <div className="bg-white/10 p-4 rounded-full backdrop-blur-md group-hover:bg-white/20 transition-colors">
          <ChevronRight className="w-8 h-8 text-white" />
        </div>
      </div>

      {/* Desktop External Close Button */}
      <button 
        onClick={onClose} 
        className="hidden sm:flex absolute top-6 right-6 z-50 p-3 bg-white/10 hover:bg-white/20 rounded-full transition-colors backdrop-blur-md"
      >
        <X className="h-6 w-6 text-white" />
      </button>

      {/* Main Story Container - Full on mobile, max-420px and clamped height on desktop */}
      <div className="flex-1 min-h-0 w-full sm:max-w-[420px] mx-auto bg-zinc-950 sm:rounded-2xl sm:border sm:border-white/10 overflow-hidden relative flex flex-col shadow-2xl sm:my-auto sm:max-h-[95dvh] max-h-[min(100dvh,850px)]">
        
        {/* Speaker Control (Only if it's a video with original audio ON) */}
        {currentStory.type === "VIDEO" && !currentStory.originalAudioMuted && (
           <button
             onClick={(e) => {
               e.stopPropagation();
               const newMuted = !globalMuted;
               setGlobalMuted(newMuted);
               localStorage.setItem("story-sound-pref", newMuted ? "sound-off" : "sound-on");
               if (videoRef.current) {
                 videoRef.current.muted = newMuted;
                 if (!newMuted) {
                   videoRef.current.volume = currentStory.originalVolume ?? 1.0;
                   videoRef.current.play().catch(()=>{});
                 }
               }
             }}
             onMouseDown={(e) => e.stopPropagation()}
             onTouchStart={(e) => e.stopPropagation()}
             className="absolute top-14 left-4 z-50 p-2.5 bg-black/40 hover:bg-black/60 rounded-full transition-colors backdrop-blur-md pointer-events-auto"
           >
             {globalMuted ? <VolumeX className="w-5 h-5 text-white drop-shadow-md" /> : <Volume2 className="w-5 h-5 text-white drop-shadow-md" />}
           </button>
        )}
        
        {/* Progress Bars */}
        <div className="absolute top-2 left-0 right-0 z-50 flex gap-1 px-2">
          {currentUser.stories.map((s, idx) => (
            <div key={s.id} className="h-[2px] rounded-full bg-white/20 flex-1 overflow-hidden backdrop-blur-sm">
              <div 
                className="h-full bg-white transition-all duration-100 ease-linear"
                style={{ width: idx < storyIndex ? '100%' : idx === storyIndex ? `${progress}%` : '0%' }}
              />
            </div>
          ))}
        </div>

        {/* Header */}
        <div className="absolute top-6 left-0 right-0 z-50 flex items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <Avatar className="h-8 w-8 border border-white/20 shadow-lg">
              <AvatarImage src={currentUser.user.image || ""} />
              <AvatarFallback className="bg-zinc-800">{currentUser.user.username[0].toUpperCase()}</AvatarFallback>
            </Avatar>
            <div className="flex items-center gap-2 drop-shadow-md">
              <span className="font-semibold text-sm">{currentUser.user.username}</span>
              <span className="text-white/60 text-xs">{formatDistanceToNow(new Date(currentStory.createdAt), { addSuffix: true })}</span>
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            {isOwner && (
              <button onClick={handleDelete} className="p-2 hover:bg-white/10 rounded-full transition-colors group">
                <Trash2 className="h-5 w-5 text-white/80 group-hover:text-red-500" />
              </button>
            )}
            <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-full transition-colors sm:hidden z-50 relative">
              <X className="h-6 w-6" />
            </button>
          </div>
        </div>

      {/* Media Area */}
      <div 
        className="flex-1 min-h-0 relative flex items-center justify-center bg-black overflow-hidden"
        onMouseDown={() => setIsPaused(true)}
        onMouseUp={() => setIsPaused(false)}
        onTouchStart={() => setIsPaused(true)}
        onTouchEnd={() => setIsPaused(false)}
      >
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center z-20">
            <Loader2 className="w-8 h-8 animate-spin text-white/50" />
          </div>
        )}

        {currentStory.type === "IMAGE" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img 
            key={currentStory.id}
            src={currentStory.mediaUrl} 
            className="w-full h-full object-contain"
            onLoad={() => setLoading(false)}
            onError={() => setLoading(false)}
            alt="Story" 
            draggable={false}
          />
        ) : (
          <video 
            key={currentStory.id}
            ref={videoRef}
            src={currentStory.mediaUrl} 
            className="w-full h-full"
            style={{
              objectFit: "contain",
              display: "block",
              opacity: 1,
              visibility: "visible",
              position: "relative",
              zIndex: 10,
              background: "transparent"
            }}
            onLoadedMetadata={(e) => {
              console.log("[VIDEO DIAGNOSTICS] loadedmetadata");
              const video = e.currentTarget;
              if (video.duration && isFinite(video.duration)) {
                setVideoDuration(video.duration * 1000);
              }
              setLoading(false);
              // Force play to prevent deadlock where browser waits for play to load data
              video.play().catch(err => console.error("[VIDEO DIAGNOSTICS] Autoplay failed:", err));
            }}
            onLoadedData={() => {
              console.log("[VIDEO DIAGNOSTICS] loadeddata");
              setLoading(false);
            }}
            onCanPlay={() => setLoading(false)}
            onError={(e) => {
              const target = e.target as HTMLVideoElement;
              console.error("[VIDEO DIAGNOSTICS] error! Code:", target.error?.code, "Message:", target.error?.message);
              setLoading(false);
            }}
            onEnded={handleNext}
            autoPlay 
            playsInline
            muted
            loop
          />
        )}
      </div>

      {/* Navigation Zones (Invisible overlays) for Mobile/Internal tap */}
      <div 
        className="absolute top-20 bottom-20 left-0 w-1/3 z-30 cursor-pointer flex items-center p-2 opacity-0 hover:opacity-100 transition-opacity sm:hidden"
        onClick={(e) => { e.stopPropagation(); handlePrev(); }}
      >
        <ChevronLeft className="w-8 h-8 text-white drop-shadow-lg" />
      </div>
      <div 
        className="absolute top-20 bottom-20 right-0 w-1/3 z-30 cursor-pointer flex items-center justify-end p-2 opacity-0 hover:opacity-100 transition-opacity sm:hidden"
        onClick={(e) => { e.stopPropagation(); handleNext(); }}
      >
        <ChevronRight className="w-8 h-8 text-white drop-shadow-lg" />
      </div>

      {/* Bottom Interaction Area */}
      <div className="absolute bottom-0 left-0 right-0 z-40 bg-gradient-to-t from-black/80 to-transparent p-4 pb-6 sm:pb-4">
        {isOwner ? (
          <div className="flex flex-col items-center">
             <Button variant="ghost" className="text-white hover:text-white/80 hover:bg-white/10" onClick={() => setShowViewers(!showViewers)}>
                <Eye className="w-5 h-5 mr-2" />
                {viewers.length} Viewers
             </Button>

             {showViewers && (
               <div className="w-full mt-4 bg-black/60 rounded-xl max-h-[300px] overflow-y-auto backdrop-blur-md p-2">
                 {viewers.length === 0 ? (
                   <div className="text-white/60 text-center py-4 text-sm">No viewers yet</div>
                 ) : (
                   viewers.map((v, i) => (
                     <div key={i} className="flex items-center justify-between p-2 hover:bg-white/10 rounded-lg">
                        <div className="flex items-center gap-3">
                          <Avatar className="h-8 w-8">
                            <AvatarImage src={v.user.image || ""} />
                            <AvatarFallback>{v.user.username[0]?.toUpperCase()}</AvatarFallback>
                          </Avatar>
                          <span className="text-white text-sm">{v.user.username}</span>
                        </div>
                        <div className="flex gap-2 items-center text-white/80">
                           {v.liked && <Heart className="w-4 h-4 text-red-500 fill-red-500" />}
                           {v.reaction && <span className="text-lg">{v.reaction}</span>}
                        </div>
                     </div>
                   ))
                 )}
               </div>
             )}
          </div>
        ) : (
          <form onSubmit={handleReply} className="flex items-center gap-2">
            <Input 
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              onFocus={() => setIsPaused(true)}
              onBlur={() => setIsPaused(false)}
              placeholder="Reply to story..." 
              className="rounded-full bg-black/40 border-white/20 text-white placeholder:text-white/60 focus-visible:ring-1 focus-visible:ring-white h-12 px-5 backdrop-blur-sm shadow-inner" 
            />
            {replyText.trim() ? (
              <Button type="submit" size="icon" variant="ghost" disabled={isSending} className="rounded-full h-12 w-12 shrink-0 bg-blue-500 hover:bg-blue-600 text-white shadow-lg transition-colors">
                <Send className="w-5 h-5 ml-1" />
              </Button>
            ) : (
              <Button type="button" size="icon" variant="ghost" onClick={handleLike} className="rounded-full h-12 w-12 shrink-0 hover:bg-white/10">
                <Heart className={`w-6 h-6 transition-colors ${isLiked ? 'text-red-500 fill-red-500' : 'text-white'}`} />
              </Button>
            )}
          </form>
        )}
      </div>

      </div> {/* Close main story container */}
    </div>
  );
}
