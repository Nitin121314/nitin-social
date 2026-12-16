"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Heart, MessageCircle, Share2, Music, Play, Volume2, VolumeX, Bookmark, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { toggleReelLikeAction, toggleReelSaveAction, fetchReelsAction } from "@/app/actions/reels";
import { ReelComments } from "./ReelComments";
import { VerificationBadge } from "@/components/ui/VerificationBadge";

interface Reel {
  id: string;
  videoUrl: string;
  caption: string | null;
  user: {
    id: string;
    username: string | null;
    image: string | null;
    profile?: {
      isVerified?: boolean | null;
      verificationTier?: string | null;
    } | null;
  };
  _count: {
    likes: number;
    comments: number;
  };
  isLikedByMe: boolean;
  isSavedByMe: boolean;
}

export function ReelViewer({ initialReels, currentUserId }: { initialReels: Reel[], currentUserId: string }) {
  const [reels, setReels] = useState<Reel[]>(initialReels);
  const [page, setPage] = useState(2);
  const [hasMore, setHasMore] = useState(initialReels.length === 5);
  const [loadingMore, setLoadingMore] = useState(false);
  
  const observerTarget = useRef<HTMLDivElement>(null);

  const loadMore = useCallback(async () => {
    setLoadingMore(true);
    try {
      const data = await fetchReelsAction(page);
      setReels((prev) => {
        const existingIds = new Set(prev.map((r) => r.id));
        const nextItems = data.reels.filter((r) => !existingIds.has(r.id));
        return [...prev, ...nextItems];
      });
      setHasMore(data.hasMore);
      setPage(prev => prev + 1);
    } catch (error) {
      console.error(error);
    } finally {
      setLoadingMore(false);
    }
  }, [page]);

  useEffect(() => {
    const target = observerTarget.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loadingMore) {
          loadMore();
        }
      },
      { threshold: 0.1 }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMore, loadingMore, loadMore]);

  return (
    <div className="h-[100dvh] w-full overflow-y-scroll snap-y snap-mandatory bg-black no-scrollbar scroll-smooth">
      {reels.length === 0 && (
        <div className="flex h-full items-center justify-center p-4">
          <div className="glass-panel p-8 md:p-12 rounded-3xl border border-white/10 shadow-3d max-w-md w-full text-center relative overflow-hidden group">
            <div className="absolute inset-0 bg-gradient-to-br from-blue-500/10 to-purple-600/10 z-0 pointer-events-none" />
            
            <div className="relative z-10">
              <div className="relative mx-auto w-32 h-32 mb-8">
                <div className="absolute inset-0 bg-gradient-to-tr from-blue-500 to-purple-500 rounded-3xl blur-2xl opacity-40 animate-pulse"></div>
                <div className="absolute inset-0 border-2 border-white/20 rounded-3xl rotate-12 transition-transform duration-700 group-hover:rotate-45"></div>
                <div className="absolute inset-0 border-2 border-white/20 rounded-3xl -rotate-6 transition-transform duration-700 group-hover:-rotate-12 bg-white/5 backdrop-blur-xl shadow-inner flex items-center justify-center">
                  <Play className="h-12 w-12 text-white drop-shadow-[0_0_15px_rgba(255,255,255,0.8)]" />
                </div>
              </div>
              
              <h2 className="text-3xl font-bold text-white mb-3 tracking-tight drop-shadow-md">No Reels Yet</h2>
              <p className="text-white/60 mb-8 text-lg leading-relaxed">
                Watch, create, and discover short, entertaining videos. Be the first to share a moment!
              </p>
              
              <div className="flex flex-col gap-3">
                <Link href="/reels/create">
                  <Button className="w-full py-6 rounded-2xl bg-white text-black hover:bg-zinc-200 font-bold text-lg shadow-[0_0_15px_rgba(255,255,255,0.2)] hover:shadow-[0_0_25px_rgba(255,255,255,0.4)] transition-all active:scale-95">
                    Create Reel
                  </Button>
                </Link>
                <Link href="/explore">
                  <Button variant="ghost" className="w-full py-6 rounded-2xl text-white hover:bg-white/10 border border-white/10 font-bold text-lg transition-all active:scale-95">
                    Explore Creators
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
      
      {reels.map((reel) => (
        <ReelItem key={reel.id} reel={reel} currentUserId={currentUserId} />
      ))}
      
      {hasMore && (
        <div ref={observerTarget} className="h-20 flex items-center justify-center snap-start snap-always">
          <div className="w-8 h-8 border-4 border-white/20 border-t-white rounded-full animate-spin"></div>
        </div>
      )}
    </div>
  );
}

function ReelItem({ reel, currentUserId }: { reel: Reel, currentUserId: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [progress, setProgress] = useState(0);
  const [showPlayPauseIcon, setShowPlayPauseIcon] = useState(false);
  const [showComments, setShowComments] = useState(false);
  
  const [liked, setLiked] = useState(reel.isLikedByMe);
  const [likesCount, setLikesCount] = useState(reel._count.likes);
  const [saved, setSaved] = useState(reel.isSavedByMe);
  const [isPendingLike, setIsPendingLike] = useState(false);
  const [isPendingSave, setIsPendingSave] = useState(false);
  const [videoError, setVideoError] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            if (videoRef.current) {
              const pref = localStorage.getItem('reels-sound-pref');
              const wantsSound = pref !== 'off';
              
              if (wantsSound) {
                videoRef.current.muted = false;
                videoRef.current.play().then(() => {
                  setIsMuted(false);
                  setIsPlaying(true);
                }).catch(() => {
                  // Autoplay with sound rejected. Fallback to muted.
                  if (videoRef.current) {
                    videoRef.current.muted = true;
                    videoRef.current.play().then(() => {
                      setIsMuted(true);
                      setIsPlaying(true);
                    }).catch(() => setIsPlaying(false));
                  }
                });
              } else {
                videoRef.current.muted = true;
                videoRef.current.play().then(() => {
                  setIsMuted(true);
                  setIsPlaying(true);
                }).catch(() => setIsPlaying(false));
              }
            }
          } else {
            videoRef.current?.pause();
            setIsPlaying(false);
          }
        });
      },
      { threshold: 0.7 }
    );

    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  const handleTimeUpdate = () => {
    if (videoRef.current) {
      const current = videoRef.current.currentTime;
      const total = videoRef.current.duration;
      setProgress((current / total) * 100);
    }
  };

  const enableSoundAndPlay = () => {
    if (videoRef.current) {
      const pref = localStorage.getItem('reels-sound-pref');
      const wantsSound = pref !== 'off';
      
      if (wantsSound) {
        videoRef.current.muted = false;
        videoRef.current.volume = 1;
        setIsMuted(false);
      }
      
      const playPromise = videoRef.current.play();
      if (playPromise !== undefined) {
        playPromise.then(() => {
          setIsPlaying(true);
        }).catch((error) => {
          console.error("Autoplay prevented:", error);
        });
      } else {
        setIsPlaying(true);
      }
    }
  };

  const togglePlay = () => {
    if (videoRef.current) {
      const pref = localStorage.getItem('reels-sound-pref');
      const wantsSound = pref !== 'off';

      if (isPlaying) {
        if (wantsSound && isMuted) {
          enableSoundAndPlay();
        } else {
          videoRef.current.pause();
          setIsPlaying(false);
        }
      } else {
        enableSoundAndPlay();
      }
      setShowPlayPauseIcon(true);
      setTimeout(() => setShowPlayPauseIcon(false), 800);
    }
  };

  const toggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (videoRef.current) {
      const newMuted = !isMuted;
      videoRef.current.muted = newMuted;
      setIsMuted(newMuted);
      localStorage.setItem('reels-sound-pref', newMuted ? 'off' : 'on');
    }
  };

  const handleLike = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if(isPendingLike) return;
    setIsPendingLike(true);
    const newLiked = !liked;
    setLiked(newLiked);
    setLikesCount(prev => newLiked ? prev + 1 : prev - 1);
    try {
      await toggleReelLikeAction(reel.id);
    } catch {
      setLiked(liked); // revert on error
      setLikesCount(prev => liked ? prev + 1 : prev - 1);
    } finally {
      setIsPendingLike(false);
    }
  };

  const handleSave = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if(isPendingSave) return;
    setIsPendingSave(true);
    const newSaved = !saved;
    setSaved(newSaved);
    try {
      await toggleReelSaveAction(reel.id);
    } catch {
      setSaved(saved); // revert on error
    } finally {
      setIsPendingSave(false);
    }
  };

  const handleShare = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const url = `${window.location.origin}/p/${reel.id}`; // using p/[id] for now, or reels/[id]
    if (navigator.share) {
      navigator.share({ title: "Check out this Reel", url }).catch(console.error);
    } else {
      navigator.clipboard.writeText(url);
      alert("Link copied!");
    }
  };

  const renderCaptionWithHashtags = (caption: string) => {
    return caption.split(/(\s+)/).map((word, i) => {
      if (word.startsWith("#") && word.length > 1) {
        return (
          <Link 
            key={i} 
            href={`/explore/tags/${word.slice(1).toLowerCase()}`}
            className="text-blue-400 hover:text-blue-300 font-semibold transition-colors pointer-events-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {word}
          </Link>
        );
      }
      return <span key={i}>{word}</span>;
    });
  };

  return (
    <div 
      ref={containerRef} 
      className="relative h-[100dvh] w-full max-w-md mx-auto snap-start snap-always bg-black flex items-center justify-center overflow-hidden"
    >
      {videoError ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-900 z-10 px-4 text-center">
          <div className="w-16 h-16 bg-white/10 rounded-full flex items-center justify-center mb-4">
            <VolumeX className="w-8 h-8 text-white/50" />
          </div>
          <p className="text-white font-semibold mb-2">Unable to play this reel</p>
          <p className="text-white/50 text-sm mb-6">The media file might be missing or corrupted.</p>
          <Button variant="secondary" onClick={() => setVideoError(false)} className="rounded-xl px-6">
            Retry
          </Button>
        </div>
      ) : (
        <video
          ref={videoRef}
          src={reel.videoUrl}
          className="h-full w-full object-cover cursor-pointer"
          loop
          playsInline
          muted={isMuted}
          onClick={togglePlay}
          onTimeUpdate={handleTimeUpdate}
          onError={() => setVideoError(true)}
        />
      )}

      {/* Play/Pause indicator flash */}
      <AnimatePresence>
        {showPlayPauseIcon && !isPlaying && (
          <motion.div
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.5 }}
            transition={{ duration: 0.4 }}
            className="absolute inset-0 m-auto h-24 w-24 flex items-center justify-center bg-black/40 backdrop-blur-md rounded-full pointer-events-none z-50 shadow-[0_0_30px_rgba(0,0,0,0.5)]"
          >
            <Play className="h-12 w-12 text-white fill-white ml-2" />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Progress Bar */}
      <div className="absolute top-0 left-0 w-full h-1 bg-white/20 z-50">
        <div className="h-full bg-white/90" style={{ width: `${progress}%` }} />
      </div>

      <div className="absolute bottom-0 left-0 w-full h-2/3 bg-gradient-to-t from-black via-black/40 to-transparent pointer-events-none z-10" />

      {/* Mute Button */}
      <button 
        onClick={toggleMute}
        className="absolute top-6 right-4 p-3 bg-black/40 backdrop-blur-md rounded-full z-20 text-white hover:bg-black/60 transition-colors"
      >
        {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
      </button>

      {/* Right Side Actions */}
      <div className="absolute right-2 sm:right-4 bottom-[calc(env(safe-area-inset-bottom,16px)+80px)] md:bottom-[calc(env(safe-area-inset-bottom,16px)+72px)] flex flex-col items-center gap-3 md:gap-4 z-20">
        
        {/* Profile / Follow */}
        <Link href={`/${reel.user.username}`} className="relative mb-1 md:mb-2 group cursor-pointer" onClick={(e) => e.stopPropagation()} aria-label="View profile">
          <Avatar className="h-10 w-10 md:h-11 md:w-11 border-2 border-white relative z-10 shadow-lg">
            <AvatarImage src={reel.user.image || ""} className="object-cover w-full h-full" />
            <AvatarFallback className="bg-zinc-900 text-white">{reel.user.username?.[0]?.toUpperCase()}</AvatarFallback>
          </Avatar>
        </Link>

        {/* Like */}
        <motion.button aria-label={liked ? "Unlike reel" : "Like reel"} whileTap={{ scale: 0.8 }} onClick={handleLike} className="flex flex-col items-center gap-1 group min-h-[44px] min-w-[44px]">
          <div className={`p-2.5 rounded-full glass-panel shadow-3d border border-white/10 transition-colors ${liked ? 'bg-white/20' : 'hover:bg-white/20 focus-visible:bg-white/20'}`}>
            <Heart className={`h-6 w-6 transition-all ${liked ? "fill-red-500 text-red-500 drop-shadow-[0_0_12px_rgba(239,68,68,0.8)]" : "text-white"}`} />
          </div>
          <span className="text-white text-xs font-bold drop-shadow-md">{likesCount}</span>
        </motion.button>
        
        {/* Comment */}
        <motion.button aria-label="View comments" whileTap={{ scale: 0.8 }} onClick={() => setShowComments(true)} className="flex flex-col items-center gap-1 group min-h-[44px] min-w-[44px]">
          <div className="p-2.5 rounded-full glass-panel shadow-3d border border-white/10 hover:bg-white/20 focus-visible:bg-white/20 transition-colors">
            <MessageCircle className="h-6 w-6 text-white" />
          </div>
          <span className="text-white text-xs font-bold drop-shadow-md">{reel._count.comments}</span>
        </motion.button>
        
        {/* Save */}
        <motion.button aria-label={saved ? "Remove reel from saved" : "Save reel"} whileTap={{ scale: 0.8 }} onClick={handleSave} className="flex flex-col items-center gap-1 group min-h-[44px] min-w-[44px]">
          <div className={`p-2.5 rounded-full glass-panel shadow-3d border border-white/10 transition-colors ${saved ? 'bg-white/20' : 'hover:bg-white/20 focus-visible:bg-white/20'}`}>
            <Bookmark className={`h-6 w-6 transition-all ${saved ? "fill-white text-white drop-shadow-[0_0_12px_rgba(255,255,255,0.8)]" : "text-white"}`} />
          </div>
        </motion.button>
        
        {/* Share */}
        <motion.button aria-label="Share reel" whileTap={{ scale: 0.8 }} onClick={handleShare} className="flex flex-col items-center gap-1 group min-h-[44px] min-w-[44px]">
          <div className="p-2.5 rounded-full glass-panel shadow-3d border border-white/10 hover:bg-white/20 focus-visible:bg-white/20 transition-colors">
            <Share2 className="h-6 w-6 text-white" />
          </div>
        </motion.button>

        {/* More */}
        <DropdownMenu>
          <DropdownMenuTrigger render={<motion.button aria-label="More options" whileTap={{ scale: 0.8 }} onClick={(e) => e.stopPropagation()} className="flex flex-col items-center gap-1 group focus-visible:outline-none min-h-[44px] min-w-[44px]" />}>
            <div className="p-2.5 rounded-full glass-panel shadow-3d border border-white/10 hover:bg-white/20 focus-visible:bg-white/20 transition-colors">
              <MoreHorizontal className="h-6 w-6 text-white" />
            </div>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={10} className="w-48 bg-zinc-900 border-white/10 text-white rounded-xl shadow-2xl mb-2">
            {reel.user.id === currentUserId ? (
              <DropdownMenuItem onClick={async () => {
                if(confirm("Delete this reel?")) {
                  await import("@/app/actions/reels").then(m => m.deleteReelAction(reel.id));
                }
              }} className="text-red-500 hover:text-red-400 focus:text-red-400 focus:bg-white/10 cursor-pointer py-3 rounded-lg font-semibold">
                Delete Reel
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onClick={() => alert("Report submitted.")} className="text-red-500 hover:text-red-400 focus:text-red-400 focus:bg-white/10 cursor-pointer py-3 rounded-lg font-semibold">
                Report
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Music Record */}
        <div className="relative mt-1 md:mt-2">
          <div className="absolute -inset-1 bg-gradient-to-r from-cyan-400 to-blue-600 rounded-full blur-md opacity-50 animate-pulse"></div>
          <div className="h-8 w-8 md:h-9 md:w-9 rounded-full border-2 border-white overflow-hidden flex items-center justify-center relative z-10 animate-[spin_5s_linear_infinite] shadow-xl bg-zinc-900">
             <Music className="h-4 w-4 text-white" />
          </div>
        </div>
      </div>

      {/* User info and caption */}
      <div className="absolute bottom-[calc(env(safe-area-inset-bottom,16px)+64px)] md:bottom-[calc(env(safe-area-inset-bottom,16px)+24px)] left-4 pr-[70px] text-white flex flex-col gap-3 z-20 max-w-[80%] pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          <Link href={`/${reel.user.username}`} className="font-bold text-base md:text-lg hover:text-blue-400 transition-colors drop-shadow-lg drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)] inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            <span>@{reel.user.username}</span>
            <VerificationBadge
              isVerified={reel.user.profile?.isVerified}
              verificationTier={reel.user.profile?.verificationTier}
              size="sm"
            />
          </Link>
        </div>
        
        {reel.caption && (
          <p className="text-sm md:text-base font-medium leading-relaxed drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)] line-clamp-3 pointer-events-auto">
            {renderCaptionWithHashtags(reel.caption)}
          </p>
        )}
        
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/30 backdrop-blur-md max-w-full overflow-hidden border border-white/10 shadow-3d cursor-pointer hover:bg-black/50 transition-colors mt-2 pointer-events-auto">
          <Music className="h-4 w-4" />
          <span className="truncate w-40 text-sm font-semibold tracking-wide text-white/90">Original Audio - {reel.user.username}</span>
        </div>
      </div>

      {/* Comments Drawer */}
      <AnimatePresence>
        {showComments && (
          <>
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }}
              onClick={() => setShowComments(false)}
              className="absolute inset-0 bg-black/60 z-30" 
            />
            <motion.div 
              initial={{ y: "100%" }} 
              animate={{ y: 0 }} 
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="absolute bottom-0 left-0 w-full h-[70dvh] bg-zinc-950 rounded-t-3xl z-40 flex flex-col border-t border-white/10 shadow-2xl pb-[env(safe-area-inset-bottom,16px)]"
            >
              <div className="w-12 h-1.5 bg-white/20 rounded-full mx-auto mt-3 mb-2 cursor-pointer" onClick={() => setShowComments(false)} />
              <h3 className="text-center font-bold text-base md:text-lg border-b border-white/10 pb-3">Comments</h3>
              <div className="flex-1 min-h-0 flex flex-col relative pb-0">
                <ReelComments 
                  reelId={reel.id} 
                  currentUserId={currentUserId} 
                  reelAuthorId={reel.user.id} 
                  disableComments={false} 
                />
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
