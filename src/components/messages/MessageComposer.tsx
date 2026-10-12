"use client";

import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Send, Smile, Paperclip, Mic, Image as ImageIcon, X, Play, Pause, Square, Sticker, Gift, Search } from "lucide-react";
import { toast } from "sonner";
import EmojiPicker, { Theme } from "emoji-picker-react";

interface MessageComposerProps {
  onSend: (content: string | null, mediaUrl?: string | null, mediaType?: string | null, replyToId?: string | null) => Promise<void>;
  replyingTo: any | null;
  onCancelReply: () => void;
}

export default function MessageComposer({ onSend, replyingTo, onCancelReply }: MessageComposerProps) {
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  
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

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      toast.error("File is too large (max 10MB)");
      return;
    }

    const type = file.type.startsWith("video") ? "video" : "image";
    setFileType(type);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const clearMedia = () => {
    setSelectedFile(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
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
        // Most browsers record in webm or ogg
        const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
        setRecordedAudioBlob(blob);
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

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if ((!input.trim() && !selectedFile && !recordedAudioBlob) || sending) return;

    setSending(true);

    try {
      let finalMediaUrl = null;
      let finalMediaType = null;

      if (selectedFile) {
        // Upload image/video to /api/upload
        const formData = new FormData();
        formData.append("file", selectedFile);
        const res = await fetch("/api/upload", { method: "POST", body: formData });
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || "Upload failed");
        }
        const data = await res.json();
        finalMediaUrl = data.url;
        finalMediaType = data.type === "VIDEO" ? "video" : "image";
      } else if (recordedAudioBlob) {
        // Upload audio
        const formData = new FormData();
        let ext = "webm";
        if (recordedMimeType.includes("mp4")) ext = "mp4";
        else if (recordedMimeType.includes("mpeg")) ext = "mp3";
        else if (recordedMimeType.includes("ogg")) ext = "ogg";
        else if (recordedMimeType.includes("wav")) ext = "wav";
        
        formData.append("file", recordedAudioBlob, `voice_message.${ext}`);
        const res = await fetch("/api/upload", { method: "POST", body: formData });
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || "Voice message upload failed. Please try again.");
        }
        const data = await res.json();
        finalMediaUrl = data.url;
        finalMediaType = "audio";
      }

      await onSend(input.trim() || null, finalMediaUrl, finalMediaType, replyingTo?.id);
      
      setInput("");
      clearMedia();
      clearAudio();
      onCancelReply();
    } catch (error: any) {
      toast.error(error.message || "Failed to send");
    } finally {
      setSending(false);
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

      <form onSubmit={handleSend} className="flex gap-2 items-end p-3">
        <input type="file" ref={fileInputRef} className="hidden" accept="image/*,video/*" onChange={handleFileSelect} />
        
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
