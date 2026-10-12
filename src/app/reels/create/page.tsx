"use client";

import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "next/navigation";
import { Loader2, UploadCloud, X, Play, Pause } from "lucide-react";
import { createReelAction } from "@/app/actions/reels";

export default function CreateReelPage() {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [isPlaying, setIsPlaying] = useState(true);
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const router = useRouter();

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;

    if (!selected.type.startsWith("video/")) {
      setError("Please select a valid video file.");
      return;
    }
    
    if (selected.size > 50 * 1024 * 1024) {
      setError("Video is too large. Maximum size is 50MB.");
      return;
    }

    setError("");
    setFile(selected);
    const url = URL.createObjectURL(selected);
    setPreviewUrl(url);
    setIsPlaying(true);
  };

  const clearSelection = () => {
    setFile(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setCaption("");
    setError("");
  };

  const togglePlay = () => {
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
      } else {
        videoRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const handlePublish = async () => {
    if (!file) return;

    // Check duration
    if (videoRef.current && videoRef.current.duration > 60) {
      setError("Reels must be 60 seconds or less.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      // 1. Upload Video
      const formData = new FormData();
      formData.append("file", file);

      const uploadRes = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });

      const uploadData = await uploadRes.json();
      
      if (!uploadData.success) {
        throw new Error(uploadData.error || "Upload failed");
      }

      // 2. Create Reel Record
      await createReelAction(uploadData.url, caption);
      
      router.push("/reels");
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to publish Reel");
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-8 px-4 pb-32 min-h-[100dvh] flex flex-col relative">
      <h1 className="text-2xl font-bold text-white mb-6 tracking-tight">Create Reel</h1>

      {error && (
        <div className="bg-red-500/10 border border-red-500/50 text-red-500 p-4 rounded-xl mb-6 text-sm">
          {error}
        </div>
      )}

      {!previewUrl ? (
        <div className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-white/20 rounded-3xl bg-white/5 hover:bg-white/10 transition-colors cursor-pointer relative">
          <input 
            type="file" 
            accept="video/mp4,video/webm,video/quicktime" 
            className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
            onChange={handleFileSelect}
          />
          <UploadCloud className="w-12 h-12 text-white/50 mb-4" />
          <p className="text-white/80 font-medium">Select a video</p>
          <p className="text-white/40 text-sm mt-2">MP4, WebM or MOV up to 50MB</p>
        </div>
      ) : (
        <div className="flex flex-col gap-6 flex-1">
          <div className="relative aspect-[9/16] w-full max-w-[300px] mx-auto rounded-2xl overflow-hidden bg-black shadow-2xl border border-white/10 group">
            <video 
              ref={videoRef}
              src={previewUrl}
              className="w-full h-full object-cover"
              loop
              autoPlay
              playsInline
              muted // muted for preview to avoid annoying autoplay sound
              onLoadedMetadata={(e) => {
                if (e.currentTarget.duration > 60) {
                  setError("Video must be 60 seconds or less.");
                }
              }}
            />
            
            <button 
              onClick={togglePlay}
              className="absolute inset-0 flex items-center justify-center bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity"
            >
              {isPlaying ? <Pause className="w-12 h-12 text-white" /> : <Play className="w-12 h-12 text-white" />}
            </button>

            <button 
              onClick={clearSelection}
              className="absolute top-4 right-4 p-2 bg-black/50 backdrop-blur-md rounded-full text-white hover:bg-black/70 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-white/70 ml-1">Caption</label>
            <Textarea 
              placeholder="Write a caption... #hashtags"
              className="glass-panel border-white/10 text-white placeholder-white/40 resize-none rounded-2xl shadow-inner min-h-[100px]"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
            />
          </div>

          <Button 
            className="w-full py-6 rounded-2xl bg-white text-black hover:bg-zinc-200 font-bold text-lg mt-auto shadow-[0_0_15px_rgba(255,255,255,0.2)]"
            onClick={handlePublish}
            disabled={loading || !!error}
          >
            {loading ? <Loader2 className="w-6 h-6 animate-spin" /> : "Publish Reel"}
          </Button>
        </div>
      )}
    </div>
  );
}
