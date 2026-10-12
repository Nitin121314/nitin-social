"use client";

import React, { useRef } from "react";
import { useRouter } from "next/navigation";
import { useComposer } from "./ComposerContext";
import { PhotoEditor } from "./PhotoEditor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { X, Image as ImageIcon, Video, Film, Type, UploadCloud } from "lucide-react";
import { toast } from "sonner";

export function CreatePostFlow({ onComplete }: { onComplete: () => void }) {
  const { 
    step, setStep, 
    postType, setPostType, 
    mediaItems, setMediaItems,
    caption, setCaption,
    resetComposer
  } = useComposer();
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleClose = () => {
    resetComposer();
    onComplete();
  };

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length) return;
    const files = Array.from(e.target.files).slice(0, 20);
    
    const newItems = files.map(file => ({
      id: Math.random().toString(36).substring(2, 9),
      originalFile: file,
      originalUrl: URL.createObjectURL(file),
      type: file.type.startsWith("video/") ? "VIDEO" : ("IMAGE" as any),
      editState: {
        filter: "none",
        adjustments: { brightness: 100, contrast: 100, saturation: 100, warmth: 100, fade: 0, vignette: 0 },
        ratio: "original" as any,
        textElements: [],
        overlays: []
      }
    }));

    setMediaItems(newItems);
    setStep("EDIT");
  };

  const handlePublish = async () => {
    const hasVideoFilter = mediaItems.some(i => i.type === "VIDEO" && (i.editState.filter !== "none" || i.editState.adjustments.brightness !== 100 || i.editState.adjustments.contrast !== 100 || i.editState.textElements?.length > 0));
    if (hasVideoFilter) {
      toast.info("Note: Video filtering is not currently supported in export. The original video will be published.");
    }
    setStep("UPLOADING");
    try {
      const uploadedMedia = [];
      for (const item of mediaItems) {
        let fileToUpload = item.originalFile;
        
        if (item.type === "IMAGE") {
          const blob = await new Promise<Blob | null>((resolve) => {
            const img = new Image();
            img.src = item.originalUrl;
            img.onload = () => {
              const canvas = document.createElement("canvas");
              canvas.width = img.width;
              canvas.height = img.height;
              const ctx = canvas.getContext("2d");
              if (!ctx) return resolve(null);
              
              const { filter, adjustments } = item.editState;
              let cssFilter = filter !== "none" ? filter : "";
              if (adjustments.brightness && adjustments.brightness !== 100) cssFilter += ` brightness(${adjustments.brightness}%)`;
              if (adjustments.contrast && adjustments.contrast !== 100) cssFilter += ` contrast(${adjustments.contrast}%)`;
              if (adjustments.saturation && adjustments.saturation !== 100) cssFilter += ` saturate(${adjustments.saturation}%)`;
              if (adjustments.warmth && adjustments.warmth !== 100) cssFilter += ` sepia(${Math.abs(adjustments.warmth - 100) / 2}%)`; 
              if (adjustments.fade && adjustments.fade > 0) cssFilter += ` opacity(${100 - adjustments.fade / 2}%)`; 
              
              ctx.filter = cssFilter.trim() || "none";
              ctx.drawImage(img, 0, 0, img.width, img.height);
              ctx.filter = "none";
              
              if (item.editState.textElements) {
                item.editState.textElements.forEach((t: any) => {
                  const fontSize = (t.size / 100) * img.height; 
                  ctx.font = `bold ${fontSize}px "${t.font}"`;
                  ctx.fillStyle = t.color;
                  ctx.textAlign = 'center';
                  ctx.textBaseline = 'middle';
                  const x = (t.x / 100) * img.width;
                  const y = (t.y / 100) * img.height;
                  ctx.shadowColor = 'rgba(0,0,0,0.8)';
                  ctx.shadowBlur = 4;
                  ctx.shadowOffsetY = 2;
                  ctx.fillText(t.text, x, y);
                });
              }
              
              canvas.toBlob(b => resolve(b), item.originalFile.type || "image/jpeg", 0.95);
            };
            img.onerror = () => resolve(null);
          });
          
          if (blob) {
            fileToUpload = new File([blob], item.originalFile.name, { type: item.originalFile.type || "image/jpeg" });
          }
        }
        
        const formData = new FormData();
        formData.append("file", fileToUpload);
        const upRes = await fetch("/api/upload", { method: "POST", body: formData });
        const upData = await upRes.json();
        if (upData.url) {
          uploadedMedia.push({ url: upData.url, type: item.type });
        }
      }

      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caption,
          mediaItems: uploadedMedia,
        })
      });

      if (!res.ok) throw new Error("Failed to create post");
      
      toast.success("Post created!");
      handleClose();
      router.refresh();
    } catch (err) {
      toast.error("Upload failed");
      setStep("DETAILS");
    }
  };

  if (step === "SELECT_TYPE") {
    return (
      <div className="flex flex-col items-center justify-center p-10 bg-zinc-950 text-white rounded-xl h-[60vh] w-full relative">
        <button onClick={handleClose} className="absolute top-4 right-4 text-zinc-400 hover:text-white"><X /></button>
        <h2 className="text-2xl font-bold mb-8">Create New Content</h2>
        <div className="grid grid-cols-2 gap-4 w-full max-w-sm">
          <button onClick={() => { setPostType("PHOTO"); setStep("SELECT_MEDIA"); }} className="p-6 bg-zinc-900 border border-zinc-800 rounded-xl hover:border-blue-500 flex flex-col items-center">
            <ImageIcon className="w-8 h-8 text-blue-400 mb-2" />
            <span>Photo / Carousel</span>
          </button>
          <button onClick={() => { setPostType("VIDEO"); setStep("SELECT_MEDIA"); }} className="p-6 bg-zinc-900 border border-zinc-800 rounded-xl hover:border-purple-500 flex flex-col items-center">
            <Video className="w-8 h-8 text-purple-400 mb-2" />
            <span>Video</span>
          </button>
          <button onClick={() => router.push("/reels/create")} className="p-6 bg-zinc-900 border border-zinc-800 rounded-xl hover:border-pink-500 flex flex-col items-center">
            <Film className="w-8 h-8 text-pink-400 mb-2" />
            <span>Reel</span>
          </button>
          <button onClick={() => { setPostType("TEXT"); setStep("DETAILS"); }} className="p-6 bg-zinc-900 border border-zinc-800 rounded-xl hover:border-green-500 flex flex-col items-center">
            <Type className="w-8 h-8 text-green-400 mb-2" />
            <span>Text Post</span>
          </button>
        </div>
      </div>
    );
  }

  if (step === "SELECT_MEDIA") {
    return (
      <div className="flex flex-col items-center justify-center p-10 bg-zinc-950 text-white rounded-xl h-[60vh] w-full relative border-2 border-dashed border-zinc-700">
        <button onClick={handleClose} className="absolute top-4 right-4 text-zinc-400 hover:text-white"><X /></button>
        <UploadCloud className="w-16 h-16 text-zinc-500 mb-4" />
        <p className="mb-4 text-zinc-400">Drag and drop photos/videos or click to browse.</p>
        <Button onClick={() => fileInputRef.current?.click()}>Select from Computer</Button>
        <input ref={fileInputRef} type="file" multiple accept="image/*,video/*" className="hidden" onChange={handleFilesSelected} />
      </div>
    );
  }

  if (step === "EDIT") {
    return (
      <div className="h-[80vh] w-[90vw] max-w-6xl flex flex-col rounded-xl overflow-hidden bg-zinc-950 text-white relative">
        <PhotoEditor />
      </div>
    );
  }

  if (step === "DETAILS" || step === "UPLOADING") {
    return (
      <div className="p-6 bg-zinc-950 text-white rounded-xl h-[60vh] w-full max-w-2xl relative flex flex-col">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold">New Post Details</h2>
          <button onClick={handleClose} className="text-zinc-400 hover:text-white"><X /></button>
        </div>
        
        <div className="flex-1 overflow-y-auto space-y-4">
          <Textarea 
            placeholder="Write a caption (up to 5000 words)..." 
            value={caption} 
            onChange={(e) => setCaption(e.target.value)} 
            className="bg-zinc-900 border-zinc-800 h-32"
          />
          {/* Audio, Location, Poll, Collaborators UI triggers would go here */}
        </div>

        <div className="mt-4 flex justify-between">
          <Button variant="ghost" onClick={() => setStep("EDIT")}>Back to Edit</Button>
          <Button onClick={handlePublish} disabled={step === "UPLOADING"}>
            {step === "UPLOADING" ? "Publishing..." : "Publish Post"}
          </Button>
        </div>
      </div>
    );
  }

  return null;
}


