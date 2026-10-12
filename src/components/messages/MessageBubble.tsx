"use client";

import { format } from "date-fns";
import { Check, CheckCheck, Play, Pause, Reply } from "lucide-react";
import Image from "next/image";
import { useState, useRef } from "react";

interface MessageBubbleProps {
  message: any;
  isMe: boolean;
  isRead: boolean;
  showReadStatus: boolean;
  onReply: (msg: any) => void;
  onMediaClick: (url: string, type: "image" | "video") => void;
}

export default function MessageBubble({ message, isMe, isRead, showReadStatus, onReply, onMediaClick }: MessageBubbleProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement>(null);

  const formatTime = (seconds: number) => {
    if (isNaN(seconds) || !isFinite(seconds)) return "0:00";
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const toggleAudio = () => {
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
      } else {
        // Simple single-player enforcement
        document.querySelectorAll('audio').forEach(a => {
          if (a !== audioRef.current && !a.paused) {
            a.pause();
            // We dispatch an event so React state can catch up if needed, but standard onPause works
          }
        });
        audioRef.current.play().catch(e => console.error("Playback failed:", e));
      }
    }
  };

  const handleAudioEnd = () => {
    setIsPlaying(false);
    setCurrentTime(0);
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
    }
  };

  return (
    <div className={`flex flex-col group ${isMe ? 'items-end' : 'items-start'}`}>
      
      {/* Reply Reference */}
      {message.replyTo && (
        <div className={`flex items-center gap-2 mb-1 text-[12px] opacity-70 ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
          <Reply className="w-3 h-3" />
          <span className="font-semibold">{message.replyTo.sender?.username}</span>
          <span className="truncate max-w-[150px]">{message.replyTo.content || "Media"}</span>
        </div>
      )}

      <div className={`flex items-center gap-2 max-w-full ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
        
        {/* Reply Button (Hover) */}
        <button 
          onClick={() => onReply(message)}
          className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-full hover:bg-white/10 text-white/50 hover:text-white"
        >
          <Reply className="w-4 h-4" />
        </button>

        <div className={`relative px-4 py-2.5 rounded-2xl text-[15px] leading-relaxed shadow-sm min-w-[60px] break-words
          ${isMe 
            ? 'bg-blue-600 text-white rounded-br-sm' 
            : 'bg-zinc-800 text-white rounded-bl-sm border border-white/5'
          }`}
        >
          {/* Media Content */}
          {message.mediaUrl && (
            <div className={`mb-2 overflow-hidden rounded-xl ${message.content ? 'mt-1' : '-mx-2 -my-1.5'}`}>
              {message.mediaType === "image" && (
                <div 
                  className="relative cursor-pointer hover:opacity-90 transition-opacity"
                  onClick={() => onMediaClick(message.mediaUrl, "image")}
                >
                  <img src={message.mediaUrl} alt="Image" className="max-w-[250px] max-h-[300px] object-cover rounded-xl" />
                </div>
              )}
              {message.mediaType === "video" && (
                <div 
                  className="relative cursor-pointer bg-black rounded-xl overflow-hidden"
                  onClick={() => onMediaClick(message.mediaUrl, "video")}
                >
                  <video src={message.mediaUrl} className="max-w-[250px] max-h-[300px] object-cover" />
                  <div className="absolute inset-0 flex items-center justify-center bg-black/20">
                    <div className="w-10 h-10 bg-black/50 rounded-full flex items-center justify-center backdrop-blur-md">
                      <Play className="w-4 h-4 text-white ml-0.5" />
                    </div>
                  </div>
                </div>
              )}
              {message.mediaType === "audio" && (
                <div className="flex flex-col gap-1 bg-black/20 p-2 rounded-xl min-w-[220px] my-1">
                  <div className="flex items-center gap-3">
                    <button 
                      onClick={toggleAudio} 
                      className="w-10 h-10 rounded-full bg-blue-500 hover:bg-blue-400 flex items-center justify-center shrink-0 text-white"
                    >
                      {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
                    </button>
                    
                    <div 
                      className="flex-1 h-2 bg-white/20 rounded-full overflow-hidden cursor-pointer relative"
                      onClick={(e) => {
                        if (!audioRef.current || !duration) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const pos = (e.clientX - rect.left) / rect.width;
                        audioRef.current.currentTime = pos * duration;
                      }}
                    >
                      <div 
                        className="absolute top-0 left-0 h-full bg-white transition-all duration-75" 
                        style={{ width: `${duration ? (currentTime / duration) * 100 : 0}%` }} 
                      />
                    </div>
                  </div>
                  
                  <div className="flex justify-end px-1">
                    <span className="text-[10px] text-white/60">
                      {formatTime(currentTime)} / {formatTime(duration)}
                    </span>
                  </div>
                  
                  <audio 
                    ref={audioRef} 
                    src={message.mediaUrl} 
                    className="hidden"
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    onEnded={handleAudioEnd}
                    onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                    onLoadedMetadata={(e) => {
                      if (e.currentTarget.duration === Infinity) {
                        e.currentTarget.currentTime = 1e101;
                        setTimeout(() => {
                          if (audioRef.current) {
                            audioRef.current.currentTime = 0;
                            setDuration(audioRef.current.duration);
                          }
                        }, 100);
                      } else {
                        setDuration(e.currentTarget.duration);
                      }
                    }}
                  />
                </div>
              )}
            </div>
          )}

          {/* Text Content */}
          {message.content && (
            <div>{message.content}</div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5 px-1 mt-1">
        <span className="text-[10px] text-white/40 font-medium">
          {format(new Date(message.createdAt), "HH:mm")}
        </span>
        {showReadStatus && (
          isRead ? (
            <CheckCheck className="w-3 h-3 text-blue-400" />
          ) : (
            <Check className="w-3 h-3 text-white/40" />
          )
        )}
      </div>
    </div>
  );
}
