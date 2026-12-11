"use client";

import { format } from "date-fns";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  CheckCheck,
  Pause,
  Phone,
  Play,
  Reply,
  Video,
  X,
} from "lucide-react";
import { useState, useRef } from "react";

export type CallEventOutcome = "ANSWERED" | "MISSED" | "DECLINED" | "CANCELLED" | "FAILED";

export interface CallEventPayload {
  callId: string;
  callType: "AUDIO" | "VIDEO";
  outcome: CallEventOutcome;
  callerId: string;
  receiverId: string;
  durationSeconds: number | null;
  startedAt: string;
  endedAt: string;
}

const VALID_CALL_OUTCOMES = new Set<CallEventOutcome>([
  "ANSWERED",
  "MISSED",
  "DECLINED",
  "CANCELLED",
  "FAILED",
]);

export function parseCallEvent(rawContent: unknown): CallEventPayload | null {
  if (typeof rawContent !== "string" || !rawContent.trim().startsWith("{")) {
    return null;
  }
  try {
    const parsed = JSON.parse(rawContent) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const callType = parsed.callType;
    const outcome = parsed.outcome;
    const callerId = parsed.callerId;
    const receiverId = parsed.receiverId;
    const callId = parsed.callId;

    if (
      typeof callId !== "string" ||
      (callType !== "AUDIO" && callType !== "VIDEO") ||
      typeof outcome !== "string" ||
      !VALID_CALL_OUTCOMES.has(outcome as CallEventOutcome) ||
      typeof callerId !== "string" ||
      typeof receiverId !== "string"
    ) {
      return null;
    }

    const durationSeconds =
      typeof parsed.durationSeconds === "number" && Number.isFinite(parsed.durationSeconds)
        ? Math.max(0, Math.floor(parsed.durationSeconds))
        : null;

    return {
      callId,
      callType,
      outcome: outcome as CallEventOutcome,
      callerId,
      receiverId,
      durationSeconds,
      startedAt: typeof parsed.startedAt === "string" ? parsed.startedAt : "",
      endedAt: typeof parsed.endedAt === "string" ? parsed.endedAt : "",
    };
  } catch {
    return null;
  }
}

export function formatCallDuration(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safeSeconds / 60).toString().padStart(2, "0");
  const secs = (safeSeconds % 60).toString().padStart(2, "0");
  return `${mins}:${secs}`;
}

export interface BubbleMessage {
  id: string;
  senderId: string;
  content?: string | null;
  mediaUrl?: string | null;
  mediaType?: string | null;
  createdAt: string | Date;
  replyTo?: {
    content?: string | null;
    sender?: { username?: string | null } | null;
  } | null;
  [key: string]: unknown;
}

interface MessageBubbleProps {
  message: BubbleMessage;
  currentUserId?: string;
  isMe: boolean;
  isRead: boolean;
  showReadStatus: boolean;
  onReply: (msg: BubbleMessage) => void;
  onMediaClick: (url: string, type: "image" | "video") => void;
}

export default function MessageBubble({
  message,
  currentUserId,
  isMe,
  isRead,
  showReadStatus,
  onReply,
  onMediaClick,
}: MessageBubbleProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement>(null);

  if (message.mediaType === "call_event") {
    const callEvent = parseCallEvent(message.content);
    if (callEvent) {
      const isOutgoing = currentUserId ? callEvent.callerId === currentUserId : isMe;
      const isVideo = callEvent.callType === "VIDEO";
      const eventDateRaw = callEvent.startedAt || callEvent.endedAt || message.createdAt;
      const parsedDate = new Date(eventDateRaw);
      const formattedDate = Number.isNaN(parsedDate.getTime())
        ? format(new Date(message.createdAt), "d MMM, h:mm a")
        : format(parsedDate, "d MMM, h:mm a");

      const showDuration =
        callEvent.outcome === "ANSWERED" && callEvent.durationSeconds !== null;

      const isNegativeOutcome =
        callEvent.outcome === "MISSED" ||
        callEvent.outcome === "DECLINED" ||
        callEvent.outcome === "FAILED";

      const statusLabel = (() => {
        switch (callEvent.outcome) {
          case "ANSWERED":
            return `${isOutgoing ? "Outgoing" : "Incoming"} · Answered`;
          case "MISSED":
            return "Missed call";
          case "DECLINED":
            return "Declined";
          case "CANCELLED":
            return `${isOutgoing ? "Outgoing" : "Incoming"} · Cancelled`;
          case "FAILED":
            return "Failed";
        }
      })();

      return (
        <div className="flex justify-center my-2">
          <div
            className={`flex items-start gap-3 px-4 py-3 rounded-2xl border backdrop-blur-sm max-w-[300px] shadow-sm ${
              isNegativeOutcome
                ? "bg-red-950/30 border-red-500/20 text-white"
                : "bg-zinc-900/90 border-white/10 text-white"
            }`}
          >
            <div
              className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                isNegativeOutcome
                  ? "bg-red-500/15 text-red-400"
                  : "bg-emerald-500/15 text-emerald-400"
              }`}
            >
              {isVideo ? <Video className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-[14px] font-semibold leading-tight text-white">
                {isVideo ? "Video call" : "Audio call"}
              </span>
              <span
                className={`flex items-center gap-1 text-[12px] font-medium mt-1 ${
                  isNegativeOutcome ? "text-red-400" : "text-white/75"
                }`}
              >
                {callEvent.outcome === "MISSED" ? (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                ) : callEvent.outcome === "DECLINED" || callEvent.outcome === "FAILED" ? (
                  <X className="w-3.5 h-3.5 shrink-0" />
                ) : isOutgoing ? (
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <ArrowDownLeft className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{statusLabel}</span>
              </span>
              <span className="text-[11px] text-white/45 mt-1">
                {formattedDate}
                {showDuration && callEvent.durationSeconds !== null
                  ? ` · ${formatCallDuration(callEvent.durationSeconds)}`
                  : ""}
              </span>
            </div>
          </div>
        </div>
      );
    }
  }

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
                  onClick={() => onMediaClick(message.mediaUrl as string, "image")}
                >
                  <img src={message.mediaUrl} alt="Image" className="max-w-[250px] max-h-[300px] object-cover rounded-xl" />
                </div>
              )}
              {message.mediaType === "video" && (
                <div 
                  className="relative cursor-pointer bg-black rounded-xl overflow-hidden"
                  onClick={() => onMediaClick(message.mediaUrl as string, "video")}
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
