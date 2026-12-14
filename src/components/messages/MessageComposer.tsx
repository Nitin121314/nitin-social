"use client";

import { useState, useRef, useEffect } from "react";
import { useSession } from "next-auth/react";
import { upload } from "@vercel/blob/client";
import { Button } from "@/components/ui/button";
import { Send, Smile, Paperclip, Mic, Image as ImageIcon, X, Play, Pause, Square, Sticker, Gift, Search } from "lucide-react";
import { toast } from "sonner";
import EmojiPicker, { Theme } from "emoji-picker-react";

const MAX_MESSAGE_MEDIA_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_LOCAL_FALLBACK_BYTES = 4.5 * 1024 * 1024; // Matches /api/upload server cap

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

const ALLOWED_VIDEO_TYPES: Record<string, string> = {
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
};

const ALLOWED_AUDIO_TYPES: Record<string, string> = {
  "audio/webm": "webm",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "audio/aac": "aac",
};

function createClientUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function readJsonSafe<T>(res: Response): Promise<T | null> {
  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    return null;
  }
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

interface MessageComposerProps {
  onSend: (content: string | null, mediaUrl?: string | null, mediaType?: string | null, replyToId?: string | null) => Promise<void>;
  replyingTo: any | null;
  onCancelReply: () => void;
}

export default function MessageComposer({ onSend, replyingTo, onCancelReply }: MessageComposerProps) {
  const { data: session, status: sessionStatus } = useSession();
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  
  // Popovers
  const [showEmoji, setShowEmoji] = useState(false);
  const [showGiphy, setShowGiphy] = useState<{ show: boolean, type: "gifs" | "stickers" }>({ show: false, type: "gifs" });
  
  // Giphy Search
  const [giphyQuery, setGiphyQuery] = useState("");
  const [giphyResults, setGiphyResults] = useState<any[]>([]);
  const [giphyLoading, setGiphyLoading] = useState(false);

  // Media Preview States
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileType, setFileType] = useState<"image" | "video" | null>(null);

  // Audio Recording States
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const recordingTimerRef = useRef<NodeJS.Timeout | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [recordedAudioBlob, setRecordedAudioBlob] = useState<Blob | null>(null);
  const [recordedMimeType, setRecordedMimeType] = useState<string>("");

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const [previewIsPlaying, setPreviewIsPlaying] = useState(false);
  const [previewCurrentTime, setPreviewCurrentTime] = useState(0);
  const [previewDuration, setPreviewDuration] = useState(0);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const emojiRef = useRef<HTMLDivElement>(null);
  const giphyRef = useRef<HTMLDivElement>(null);

  // Close popovers on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (emojiRef.current && !emojiRef.current.contains(event.target as Node)) {
        setShowEmoji(false);
      }
      if (giphyRef.current && !giphyRef.current.contains(event.target as Node)) {
        setShowGiphy({ show: false, type: "gifs" });
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Fetch Giphy
  useEffect(() => {
    if (!showGiphy.show) return;
    const fetchGiphy = async () => {
      setGiphyLoading(true);
      try {
        const apiKey = process.env.NEXT_PUBLIC_GIPHY_API_KEY;
        if (!apiKey) {
          toast.error("GIPHY API Key missing");
          setGiphyLoading(false);
          return;
        }
        
        const endpoint = giphyQuery 
          ? `https://api.giphy.com/v1/${showGiphy.type}/search?api_key=${apiKey}&q=${encodeURIComponent(giphyQuery)}&limit=20&rating=pg`
          : `https://api.giphy.com/v1/${showGiphy.type}/trending?api_key=${apiKey}&limit=20&rating=pg`;
          
        const res = await fetch(endpoint);
        const data = await res.json();
        
        if (data.data) {
          setGiphyResults(data.data);
        } else {
          setGiphyResults([]);
          if (data.meta && data.meta.msg) toast.error(`GIPHY Error: ${data.meta.msg}`);
        }
      } catch (err) {
        setGiphyResults([]);
      } finally {
        setGiphyLoading(false);
      }
    };

    const delay = setTimeout(fetchGiphy, 500); // debounce
    return () => clearTimeout(delay);
  }, [giphyQuery, showGiphy]);

  useEffect(() => {
    const currentUrl = previewUrl;
    return () => {
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [previewUrl]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const mimeType = file.type.split(";")[0].trim().toLowerCase();
    const isImage = Boolean(ALLOWED_IMAGE_TYPES[mimeType]);
    const isVideo = Boolean(ALLOWED_VIDEO_TYPES[mimeType]);

    if (!isImage && !isVideo) {
      toast.error("Unsupported file format. Use JPEG, PNG, WebP, GIF, AVIF, MP4, MOV, or WebM.");
      e.target.value = "";
      return;
    }

    if (file.size === 0) {
      toast.error("Selected file is empty.");
      e.target.value = "";
      return;
    }

    if (file.size > MAX_MESSAGE_MEDIA_BYTES) {
      toast.error("File is too large (max 10MB).");
      e.target.value = "";
      return;
    }

    setFileType(isVideo ? "video" : "image");
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const clearMedia = () => {
    if (sending) return;
    setSelectedFile(null);
    setPreviewUrl(null);
    setFileType(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];

      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = () => {
        const rawMime = (recorder.mimeType || "audio/webm").split(";")[0].trim().toLowerCase();
        const normalizedMime = ALLOWED_AUDIO_TYPES[rawMime] ? rawMime : "audio/webm";
        const blob = new Blob(chunks, { type: normalizedMime });
        setRecordedAudioBlob(blob);
        setRecordedMimeType(normalizedMime);
        setRecordedAudioUrl(URL.createObjectURL(blob));
      };

      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
    } catch (error) {
      console.error(error);
      toast.error("Microphone access denied or unavailable.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      mediaRecorderRef.current.stream.getTracks().forEach(t => t.stop());
    }
  };

  const clearAudio = () => {
    if (recordedAudioUrl) {
      URL.revokeObjectURL(recordedAudioUrl);
    }
    setRecordedAudioUrl(null);
    setRecordedAudioBlob(null);
    setRecordedMimeType("");
    setPreviewIsPlaying(false);
    setPreviewCurrentTime(0);
    setPreviewDuration(0);
    audioChunksRef.current = [];
  };

  useEffect(() => {
    return () => {
      // Unmount cleanup
      if (mediaRecorderRef.current && isRecording) {
        mediaRecorderRef.current.stop();
        mediaRecorderRef.current.stream.getTracks().forEach(t => t.stop());
      }
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
      if (recordedAudioUrl) URL.revokeObjectURL(recordedAudioUrl);
    };
  }, [isRecording, recordedAudioUrl]);

  const handleEmojiClick = (emoji: any) => {
    setInput((prev) => prev + emoji.emoji);
  };

  const sendGiphy = async (url: string) => {
    try {
      setSending(true);
      await onSend(null, url, "image", replyingTo?.id);
      setShowGiphy({ show: false, type: "gifs" });
    } catch (error: any) {
      toast.error(error.message || "Failed to send gif");
    } finally {
      setSending(false);
    }
  };

  const uploadMessageMedia = async (
    body: File | Blob,
    mimeType: string,
    ext: string,
    userId: string,
    fallbackFilename?: string
  ): Promise<{
    url: string;
    uploadedViaDirectBlob: boolean;
    fallbackDeleteToken?: string;
  }> => {
    const pathname = `messages/${userId}/${createClientUuid()}.${ext}`;

    try {
      const blob = await upload(pathname, body, {
        access: "public",
        handleUploadUrl: "/api/messages/upload",
        multipart: true,
        contentType: mimeType,
        clientPayload: JSON.stringify({ contentType: mimeType, size: body.size }),
        onUploadProgress: ({ percentage }) => {
          setUploadProgress(Math.min(100, Math.round(percentage)));
        },
      });
      return { url: blob.url, uploadedViaDirectBlob: true };
    } catch {
      setUploadProgress(null);

      const capabilityRes = await fetch("/api/messages/upload", { method: "GET" }).catch(() => null);
      if (capabilityRes?.status === 401) {
        throw new Error("Please sign in again to upload media.");
      }

      const capabilityData = capabilityRes
        ? await readJsonSafe<{ directUploadAvailable?: boolean }>(capabilityRes)
        : null;

      const blobUnavailableLocally =
        capabilityRes?.status === 503 || capabilityData?.directUploadAvailable === false;

      if (!blobUnavailableLocally) {
        throw new Error("Failed to upload media. Please try again.");
      }

      if (body.size > MAX_LOCAL_FALLBACK_BYTES) {
        throw new Error(
          "Direct Blob upload is unavailable locally for files larger than 4.5MB."
        );
      }

      const formData = new FormData();
      if (fallbackFilename) {
        formData.append("file", body, fallbackFilename);
      } else {
        formData.append("file", body);
      }

      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const data = await readJsonSafe<{
        success?: boolean;
        url?: string;
        deleteToken?: string;
        error?: string;
      }>(res);

      if (!res.ok || !data?.success || typeof data.url !== "string" || !data.url) {
        if (res.status === 413) {
          throw new Error("File exceeds the 4.5MB server upload limit.");
        }
        throw new Error(data?.error || "Upload failed. Please try again.");
      }

      return {
        url: data.url,
        uploadedViaDirectBlob: false,
        fallbackDeleteToken:
          typeof data.deleteToken === "string" ? data.deleteToken : undefined,
      };
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if ((!input.trim() && !selectedFile && !recordedAudioBlob) || sending) return;

    const hasMediaToUpload = Boolean(selectedFile || recordedAudioBlob);
    if (hasMediaToUpload) {
      if (sessionStatus === "loading") {
        toast.error("Verifying your session. Please try again.");
        return;
      }
      if (!session?.user?.id) {
        toast.error("Please sign in to send media.");
        return;
      }
    }

    setSending(true);
    setUploadProgress(hasMediaToUpload ? 0 : null);

    let uploadedViaDirectBlob = false;
    let fallbackDeleteToken: string | undefined;
    let finalMediaUrl: string | null = null;
    let finalMediaType: string | null = null;

    try {
      if (selectedFile && session?.user?.id) {
        const mimeType = selectedFile.type.split(";")[0].trim().toLowerCase();
        const ext = ALLOWED_IMAGE_TYPES[mimeType] || ALLOWED_VIDEO_TYPES[mimeType];
        if (!ext) {
          throw new Error("Unsupported file format. Use JPEG, PNG, WebP, GIF, AVIF, MP4, MOV, or WebM.");
        }
        if (selectedFile.size === 0 || selectedFile.size > MAX_MESSAGE_MEDIA_BYTES) {
          throw new Error("File must be between 1 byte and 10MB.");
        }

        const result = await uploadMessageMedia(
          selectedFile,
          mimeType,
          ext,
          session.user.id
        );
        finalMediaUrl = result.url;
        uploadedViaDirectBlob = result.uploadedViaDirectBlob;
        fallbackDeleteToken = result.fallbackDeleteToken;
        finalMediaType = ALLOWED_VIDEO_TYPES[mimeType] ? "video" : "image";
      } else if (recordedAudioBlob && session?.user?.id) {
        const rawAudioMime = (recordedMimeType || recordedAudioBlob.type || "audio/webm")
          .split(";")[0]
          .trim()
          .toLowerCase();
        const ext = ALLOWED_AUDIO_TYPES[rawAudioMime];
        if (!ext) {
          throw new Error("Unsupported voice recording format.");
        }
        if (recordedAudioBlob.size === 0 || recordedAudioBlob.size > MAX_MESSAGE_MEDIA_BYTES) {
          throw new Error("Voice recording must be between 1 byte and 10MB.");
        }

        const result = await uploadMessageMedia(
          recordedAudioBlob,
          rawAudioMime,
          ext,
          session.user.id,
          `voice_message.${ext}`
        );
        finalMediaUrl = result.url;
        uploadedViaDirectBlob = result.uploadedViaDirectBlob;
        fallbackDeleteToken = result.fallbackDeleteToken;
        finalMediaType = "audio";
      }

      if (hasMediaToUpload) {
        setUploadProgress(100);
      }

      try {
        await onSend(input.trim() || null, finalMediaUrl, finalMediaType, replyingTo?.id);
      } catch (sendErr) {
        if (finalMediaUrl) {
          if (uploadedViaDirectBlob) {
            await fetch("/api/messages/upload", {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ url: finalMediaUrl }),
            }).catch(() => {});
          } else if (fallbackDeleteToken) {
            await fetch("/api/upload", {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ url: finalMediaUrl, deleteToken: fallbackDeleteToken }),
            }).catch(() => {});
          }
        }
        throw sendErr;
      }

      setInput("");
      setSelectedFile(null);
      setPreviewUrl(null);
      setFileType(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      clearAudio();
      onCancelReply();
    } catch (error: unknown) {
      const message = error instanceof Error && error.message ? error.message : "Failed to send";
      toast.error(message);
    } finally {
      setSending(false);
      setUploadProgress(null);
    }
  };

    const formatTime = (seconds: number) => {
    if (isNaN(seconds) || !isFinite(seconds)) return "0:00";
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col shrink-0 border-t border-white/10 glass-panel sticky bottom-0 z-10">
      
      {/* Reply Preview */}
      {replyingTo && (
        <div className="flex items-center justify-between px-4 py-2 bg-zinc-900/80 border-b border-white/5">
          <div className="flex flex-col flex-1 min-w-0">
            <span className="text-[12px] font-bold text-blue-400">Replying to {replyingTo.sender?.username}</span>
            <span className="text-[13px] text-white/70 truncate">{replyingTo.content || "Media"}</span>
          </div>
          <Button variant="ghost" size="icon" onClick={onCancelReply} className="h-6 w-6 text-white/50 hover:text-white rounded-full">
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* Media Preview */}
      {previewUrl && fileType && (
        <div className="p-4 flex">
          <div className="relative inline-block">
            {fileType === "image" ? (
              <img src={previewUrl} alt="Preview" className="h-24 w-auto rounded-lg border border-white/10 object-cover" />
            ) : (
              <video src={previewUrl} className="h-24 w-auto rounded-lg border border-white/10 object-cover" />
            )}
            <Button onClick={clearMedia} className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-red-500 p-0 hover:bg-red-600">
              <X className="h-4 w-4 text-white" />
            </Button>
          </div>
        </div>
      )}

      {/* Audio Preview */}
      {recordedAudioUrl && (
        <div className="p-4 flex flex-col gap-2 bg-zinc-900 border-t border-white/5">
          <div className="flex items-center gap-3">
            <Button 
              type="button"
              onClick={() => {
                if (previewAudioRef.current) {
                  if (previewIsPlaying) previewAudioRef.current.pause();
                  else previewAudioRef.current.play().catch(e => toast.error("Unable to play this voice message."));
                }
              }} 
              variant="ghost" 
              size="icon" 
              className="h-10 w-10 rounded-full bg-blue-600 hover:bg-blue-500 text-white shrink-0"
            >
              {previewIsPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
            </Button>
            
            <div 
              className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden cursor-pointer relative"
              onClick={(e) => {
                if (!previewAudioRef.current || !previewDuration) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const pos = (e.clientX - rect.left) / rect.width;
                previewAudioRef.current.currentTime = pos * previewDuration;
              }}
            >
              <div 
                className="absolute top-0 left-0 h-full bg-blue-500 transition-all duration-75" 
                style={{ width: `${previewDuration ? (previewCurrentTime / previewDuration) * 100 : 0}%` }} 
              />
            </div>
            
            <span className="text-xs text-white/50 w-12 text-right">
              {formatTime(previewCurrentTime)} / {formatTime(previewDuration)}
            </span>
            
            <Button type="button" onClick={clearAudio} variant="ghost" size="icon" className="h-8 w-8 text-red-400 hover:text-red-300 shrink-0 hover:bg-white/5 rounded-full">
              <X className="h-5 w-5" />
            </Button>
          </div>
          
          <audio 
            ref={previewAudioRef} 
            src={recordedAudioUrl} 
            className="hidden"
            onPlay={() => setPreviewIsPlaying(true)}
            onPause={() => setPreviewIsPlaying(false)}
            onEnded={() => { setPreviewIsPlaying(false); setPreviewCurrentTime(0); }}
            onTimeUpdate={(e) => setPreviewCurrentTime(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => {
              // Ensure we don't get Infinity for duration (can happen with webm)
              if (e.currentTarget.duration === Infinity) {
                // A known workaround is to set current time to a huge number, then back to 0
                e.currentTarget.currentTime = 1e101;
                setTimeout(() => {
                  if (previewAudioRef.current) {
                    previewAudioRef.current.currentTime = 0;
                    setPreviewDuration(previewAudioRef.current.duration);
                  }
                }, 100);
              } else {
                setPreviewDuration(e.currentTarget.duration);
              }
            }}
            onError={() => toast.error("Unable to play this voice message.")}
          />
        </div>
      )}

      {/* Popovers Layer */}
      <div className="relative w-full">
        {/* Emoji Picker Popover */}
        {showEmoji && (
          <div ref={emojiRef} className="absolute bottom-full left-4 mb-2 z-50">
            <EmojiPicker theme={Theme.DARK} onEmojiClick={handleEmojiClick} />
          </div>
        )}

        {/* Giphy Picker Popover */}
        {showGiphy.show && (
          <div ref={giphyRef} className="absolute bottom-full left-4 mb-2 z-50 w-[320px] max-w-[calc(100vw-2rem)] h-[400px] max-h-[60vh] bg-zinc-950 border border-white/10 rounded-xl flex flex-col overflow-hidden shadow-2xl">
            <div className="p-3 border-b border-white/10 shrink-0 flex items-center justify-between bg-zinc-950">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
                <input 
                  type="text" 
                  placeholder={`Search ${showGiphy.type}...`}
                  className="w-full bg-zinc-900 border border-white/10 rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:outline-none placeholder:text-white/40 transition-colors focus:border-white/20"
                  value={giphyQuery}
                  onChange={(e) => setGiphyQuery(e.target.value)}
                  autoFocus
                />
              </div>
              <Button type="button" variant="ghost" size="icon" onClick={() => setShowGiphy({ show: false, type: "gifs" })} className="h-9 w-9 ml-2 text-white/50 hover:text-white shrink-0">
                <X className="h-5 w-5" />
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto p-2 scrollbar-thin scrollbar-thumb-zinc-700 scrollbar-track-transparent">
              {giphyLoading ? (
                <div className="flex items-center justify-center h-full text-white/50 text-sm">Loading...</div>
              ) : giphyResults.length === 0 ? (
                <div className="flex items-center justify-center h-full text-white/50 text-sm">No results found</div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '6px' }}>
                  {giphyResults.map((item) => (
                    <div 
                      key={item.id} 
                      className="relative cursor-pointer bg-zinc-900 rounded-lg overflow-hidden group" 
                      style={{ aspectRatio: '1 / 1' }}
                      onClick={() => sendGiphy(item.images.fixed_height.url)}
                    >
                      <img 
                        src={item.images.fixed_height.url} 
                        alt={item.title} 
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        className="group-hover:scale-105 transition-transform duration-200" 
                      />
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors pointer-events-none" />
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="p-2 border-t border-white/10 shrink-0 text-center flex items-center justify-center bg-zinc-950">
              <span className="text-[10px] font-bold tracking-wider text-white/40 uppercase">Powered by GIPHY</span>
            </div>
          </div>
        )}
      </div>

      {/* Upload Progress */}
      {sending && uploadProgress !== null && (
        <div className="px-4 pt-2 pb-1 space-y-1">
          <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-blue-500 transition-all duration-200"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
          <p className="text-[11px] text-white/55">
            {uploadProgress < 100 ? `Uploading media (${uploadProgress}%)...` : "Sending message..."}
          </p>
        </div>
      )}

      <form onSubmit={handleSend} className="flex gap-2 items-end p-3">
        <input
          type="file"
          ref={fileInputRef}
          className="hidden"
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif,video/mp4,video/quicktime,video/webm"
          onChange={handleFileSelect}
        />
        
        {!recordedAudioUrl && !isRecording && (
          <div className="flex items-center gap-1 pb-1 px-1 shrink-0">
            <Button type="button" variant="ghost" size="icon" onClick={() => setShowEmoji(!showEmoji)} className="text-white/60 hover:text-white h-9 w-9 rounded-full hover:bg-white/5">
              <Smile className="w-5 h-5" />
            </Button>
            <Button type="button" variant="ghost" size="icon" onClick={() => fileInputRef.current?.click()} className="text-white/60 hover:text-white h-9 w-9 rounded-full hover:bg-white/5">
              <ImageIcon className="w-5 h-5" />
            </Button>
            <Button type="button" variant="ghost" size="icon" className="text-white/60 hover:text-white h-9 w-9 rounded-full hover:bg-white/5" onClick={() => { setShowGiphy({ show: !showGiphy.show, type: "gifs" }); setShowEmoji(false); setGiphyQuery(""); }}>
              <Gift className="w-5 h-5" />
            </Button>
            <Button type="button" variant="ghost" size="icon" className="text-white/60 hover:text-white h-9 w-9 rounded-full hover:bg-white/5" onClick={() => { setShowGiphy({ show: !showGiphy.show, type: "stickers" }); setShowEmoji(false); setGiphyQuery(""); }}>
              <Sticker className="w-5 h-5" />
            </Button>
          </div>
        )}

        <div className="flex-1 bg-zinc-900 border border-white/10 rounded-3xl min-h-[44px] flex items-center px-4 py-1 relative">
          {isRecording ? (
            <div className="flex-1 flex items-center gap-3 text-red-500 text-sm font-medium">
              <Mic className="w-4 h-4 animate-pulse" /> 
              <span>Recording... {formatTime(recordingTime)}</span>
            </div>
          ) : !recordedAudioUrl ? (
            <textarea
              placeholder="Message..."
              className="w-full bg-transparent text-white focus:outline-none text-[15px] placeholder:text-white/30 resize-none max-h-32 py-2 leading-relaxed"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={sending}
              rows={1}
            />
          ) : (
            <div className="flex-1 text-white/50 text-sm py-2">Voice message ready to send</div>
          )}
        </div>

        <div className="shrink-0 pb-1 flex items-center gap-1">
          {input.trim() || selectedFile || recordedAudioUrl ? (
            <Button 
              type="submit"
              size="icon" 
              variant="ghost"
              className="h-10 w-10 rounded-full shrink-0 bg-blue-600 text-white hover:bg-blue-700 transition-colors"
              disabled={sending}
            >
              <Send className="w-4 h-4" />
            </Button>
          ) : (
            isRecording ? (
              <Button type="button" size="icon" variant="ghost" onClick={stopRecording} className="h-10 w-10 rounded-full bg-red-600 text-white hover:bg-red-700 animate-pulse">
                <Square className="w-4 h-4 fill-current" />
              </Button>
            ) : (
              <Button type="button" size="icon" variant="ghost" onClick={startRecording} className="h-10 w-10 rounded-full text-white/60 hover:text-white hover:bg-white/5">
                <Mic className="w-5 h-5" />
              </Button>
            )
          )}
        </div>
      </form>
    </div>
  );
}
