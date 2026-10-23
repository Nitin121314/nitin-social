"use client";

import React, { useRef } from "react";
import { useRouter } from "next/navigation";
import { useComposer, type MediaType, type TextElement } from "./ComposerContext";
import { PhotoEditor } from "./PhotoEditor";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { X, Image as ImageIcon, Video, Film, Type, UploadCloud } from "lucide-react";
import { toast } from "sonner";

export function CreatePostFlow({
  onComplete,
  onRequestClose,
  isPage = false,
}: {
  onComplete: () => void;
  onRequestClose?: () => void;
  isPage?: boolean;
}) {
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
    if (onRequestClose) {
      onRequestClose();
    } else {
      resetComposer();
      onComplete();
    }
  };

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length) return;
    const files = Array.from(e.target.files).slice(0, 20);
    
    const newItems = files.map(file => ({
      id: Math.random().toString(36).substring(2, 9),
      originalFile: file,
      originalUrl: URL.createObjectURL(file),
      type: (file.type.startsWith("video/") ? "VIDEO" : "IMAGE") as MediaType,
      editState: {
        filter: "none",
        adjustments: { brightness: 100, contrast: 100, saturation: 100, warmth: 100, fade: 0, vignette: 0 },
        ratio: "original" as const,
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
      const MAX_UPLOAD_BYTES = 4.5 * 1024 * 1024; // 4.5 MB Vercel Serverless Function limit

      for (const item of mediaItems) {
        let fileToUpload = item.originalFile;
        
        if (item.type === "IMAGE") {
          const blob = await new Promise<Blob | null>((resolve) => {
            const img = new Image();
            img.src = item.originalUrl;
            img.onload = () => {
              const maxDim = 1920;
              let targetWidth = img.width;
              let targetHeight = img.height;

              if (targetWidth > maxDim || targetHeight > maxDim) {
                if (targetWidth > targetHeight) {
                  targetHeight = Math.round((targetHeight * maxDim) / targetWidth);
                  targetWidth = maxDim;
                } else {
                  targetWidth = Math.round((targetWidth * maxDim) / targetHeight);
                  targetHeight = maxDim;
                }
              }

              const canvas = document.createElement("canvas");
              canvas.width = targetWidth;
              canvas.height = targetHeight;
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
              ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
              ctx.filter = "none";
              
              if (item.editState.textElements) {
                item.editState.textElements.forEach((t: TextElement) => {
                  const fontSize = (t.size / 100) * targetHeight; 
                  ctx.font = `bold ${fontSize}px "${t.font}"`;
                  ctx.fillStyle = t.color;
                  ctx.textAlign = 'center';
                  ctx.textBaseline = 'middle';
                  const x = (t.x / 100) * targetWidth;
                  const y = (t.y / 100) * targetHeight;
                  ctx.shadowColor = 'rgba(0,0,0,0.8)';
                  ctx.shadowBlur = 4;
                  ctx.shadowOffsetY = 2;
                  ctx.fillText(t.text, x, y);
                });
              }
              
              const exportType = item.originalFile.type || "image/jpeg";
              const isPng = exportType === "image/png";
              canvas.toBlob(
                (b) => {
                  if (b && isPng && b.size > MAX_UPLOAD_BYTES) {
                    // Fallback to compressed JPEG if PNG exceeds the 4.5MB limit
                    canvas.toBlob((fallbackBlob) => resolve(fallbackBlob || b), "image/jpeg", 0.82);
                  } else {
                    resolve(b);
                  }
                },
                exportType,
                isPng ? undefined : 0.82
              );
            };
            img.onerror = () => resolve(null);
          });
          
          if (blob) {
            fileToUpload = new File([blob], item.originalFile.name, { type: blob.type || item.originalFile.type || "image/jpeg" });
          }
        }
        
        // Guard against files exceeding Vercel's 4.5MB request limit
        if (fileToUpload.size > MAX_UPLOAD_BYTES) {
          const sizeMb = (fileToUpload.size / (1024 * 1024)).toFixed(1);
          throw new Error(
            `"${fileToUpload.name || 'File'}" is ${sizeMb}MB, which exceeds the 4.5MB upload limit. Please select a smaller or shorter file.`
          );
        }

        const formData = new FormData();
        formData.append("file", fileToUpload);
        const upRes = await fetch("/api/upload", { method: "POST", body: formData });
        
        if (!upRes.ok) {
          let errorMsg = `Upload failed (${upRes.status})`;
          if (upRes.status === 413) {
            errorMsg = "File is too large for upload (exceeds 4.5MB server limit). Please select a smaller or shorter file.";
          } else {
            const contentType = upRes.headers.get("content-type") || "";
            if (contentType.includes("application/json")) {
              try {
                const errData = await upRes.json();
                if (errData?.error) errorMsg = errData.error;
              } catch {
                // Ignore parse error, use default message
              }
            } else {
              try {
                const text = await upRes.text();
                if (text && text.length < 200) errorMsg = text;
              } catch {
                // Ignore
              }
            }
          }
          throw new Error(errorMsg);
        }

        const upData = await upRes.json();
        if (upData.url) {
          uploadedMedia.push({ url: upData.url, type: item.type });
        } else {
          throw new Error(upData.error || "Upload failed: No URL returned");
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

      if (!res.ok) {
        let postError = "Failed to create post";
        try {
          const resData = await res.json();
          if (resData?.error) postError = resData.error;
        } catch {
          // ignore
        }
        throw new Error(postError);
      }
      
      toast.success("Post created!");
      handleClose();
      router.refresh();
    } catch (err: unknown) {
      console.error("[Post publish error]", err);
      const message = err instanceof Error ? err.message : "Upload failed";
      toast.error(message);
      setStep("DETAILS");
    }
  };

  if (step === "SELECT_TYPE") {
    return (
      <div className={`flex flex-col items-center justify-center p-6 sm:p-10 bg-zinc-950 text-white rounded-2xl w-full max-w-xl mx-auto relative border border-white/10 shadow-2xl ${
        isPage ? "min-h-[50vh] sm:min-h-[55vh]" : "h-[60vh]"
      }`}>
        <button
          type="button"
          onClick={handleClose}
          className="absolute top-4 right-4 text-zinc-400 hover:text-white transition-colors cursor-pointer"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>
        <h2 className="text-xl sm:text-2xl font-bold mb-6 sm:mb-8 tracking-tight">Create New Content</h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 w-full max-w-sm">
          <button
            type="button"
            onClick={() => { setPostType("PHOTO"); setStep("SELECT_MEDIA"); }}
            className="p-5 sm:p-6 bg-zinc-900 border border-zinc-800 rounded-xl hover:border-blue-500 hover:bg-zinc-850 active:scale-95 transition-all flex flex-col items-center cursor-pointer group"
          >
            <ImageIcon className="w-8 h-8 text-blue-400 mb-2 group-hover:scale-110 transition-transform" />
            <span className="text-sm sm:text-base font-medium">Photo / Carousel</span>
          </button>
          <button
            type="button"
            onClick={() => { setPostType("VIDEO"); setStep("SELECT_MEDIA"); }}
            className="p-5 sm:p-6 bg-zinc-900 border border-zinc-800 rounded-xl hover:border-purple-500 hover:bg-zinc-850 active:scale-95 transition-all flex flex-col items-center cursor-pointer group"
          >
            <Video className="w-8 h-8 text-purple-400 mb-2 group-hover:scale-110 transition-transform" />
            <span className="text-sm sm:text-base font-medium">Video</span>
          </button>
          <button
            type="button"
            onClick={() => router.push("/reels/create")}
            className="p-5 sm:p-6 bg-zinc-900 border border-zinc-800 rounded-xl hover:border-pink-500 hover:bg-zinc-850 active:scale-95 transition-all flex flex-col items-center cursor-pointer group"
          >
            <Film className="w-8 h-8 text-pink-400 mb-2 group-hover:scale-110 transition-transform" />
            <span className="text-sm sm:text-base font-medium">Reel</span>
          </button>
          <button
            type="button"
            onClick={() => { setPostType("TEXT"); setStep("DETAILS"); }}
            className="p-5 sm:p-6 bg-zinc-900 border border-zinc-800 rounded-xl hover:border-green-500 hover:bg-zinc-850 active:scale-95 transition-all flex flex-col items-center cursor-pointer group"
          >
            <Type className="w-8 h-8 text-green-400 mb-2 group-hover:scale-110 transition-transform" />
            <span className="text-sm sm:text-base font-medium">Text Post</span>
          </button>
        </div>
      </div>
    );
  }

  if (step === "SELECT_MEDIA") {
    return (
      <div className={`flex flex-col items-center justify-center p-6 sm:p-10 bg-zinc-950 text-white rounded-2xl w-full max-w-xl mx-auto relative border-2 border-dashed border-zinc-700 shadow-2xl ${
        isPage ? "min-h-[50vh] sm:min-h-[55vh]" : "h-[60vh]"
      }`}>
        <button
          type="button"
          onClick={handleClose}
          className="absolute top-4 right-4 text-zinc-400 hover:text-white transition-colors cursor-pointer"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>
        <UploadCloud className="w-14 h-14 sm:w-16 sm:h-16 text-zinc-500 mb-4" />
        <p className="mb-4 text-sm sm:text-base text-zinc-400 text-center max-w-xs">
          Drag and drop photos/videos or click to browse.
        </p>
        <Button onClick={() => fileInputRef.current?.click()} className="rounded-xl">
          Select from Computer
        </Button>
        <input ref={fileInputRef} type="file" multiple accept="image/*,video/*" className="hidden" onChange={handleFilesSelected} />
      </div>
    );
  }

  if (step === "EDIT") {
    return (
      <div className={`w-full flex flex-col rounded-2xl overflow-hidden bg-zinc-950 text-white relative border border-white/10 shadow-2xl ${
        isPage ? "h-[calc(100dvh-12rem)] min-h-[500px] max-w-5xl mx-auto" : "h-[80vh] w-[90vw] max-w-6xl"
      }`}>
        <PhotoEditor />
      </div>
    );
  }

  if (step === "DETAILS" || step === "UPLOADING") {
    return (
      <div className={`p-6 bg-zinc-950 text-white rounded-2xl w-full max-w-2xl mx-auto relative flex flex-col border border-white/10 shadow-2xl ${
        isPage ? "min-h-[50vh] sm:min-h-[55vh]" : "h-[60vh]"
      }`}>
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold tracking-tight">New Post Details</h2>
          <button
            type="button"
            onClick={handleClose}
            className="text-zinc-400 hover:text-white transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        
        <div className="flex-1 overflow-y-auto space-y-4">
          <Textarea 
            placeholder="Write a caption (up to 5000 words)..." 
            value={caption} 
            onChange={(e) => setCaption(e.target.value)} 
            className="bg-zinc-900 border-zinc-800 h-32 resize-none rounded-xl"
          />
        </div>

        <div className="mt-4 flex justify-between items-center pt-3 border-t border-white/5">
          {postType !== "TEXT" ? (
            <Button variant="ghost" onClick={() => setStep("EDIT")} className="rounded-xl">
              Back to Edit
            </Button>
          ) : (
            <Button variant="ghost" onClick={() => setStep("SELECT_TYPE")} className="rounded-xl">
              Back
            </Button>
          )}
          <Button onClick={handlePublish} disabled={step === "UPLOADING"} className="rounded-xl">
            {step === "UPLOADING" ? "Publishing..." : "Publish Post"}
          </Button>
        </div>
      </div>
    );
  }

  return null;
}


