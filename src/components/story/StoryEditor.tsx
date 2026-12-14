"use client";

import React, { useState, useRef, useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { X, Type, Music, Sticker, Wand2, SlidersHorizontal, Crop, PenTool, Check, Image as ImageIcon, Undo, Redo, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { StoryCanvas, StoryLayer, Stroke, MediaSettings } from "./StoryCanvas";
import { TextToolPanel, StickerToolPanel, DrawToolPanel, FilterToolPanel, EditToolPanel, CropToolPanel, AudioToolPanel, SelectedAudioState } from "./StoryToolPanels";
import { AudioPickerModal, AudioTrack } from "./AudioPickerModal";
import { toBlob } from "html-to-image";
import { toast } from "sonner";

interface StoryEditorProps {
  isOpen: boolean;
  onClose: () => void;
}

type Tool = "text" | "audio" | "sticker" | "filter" | "edit" | "crop" | "draw" | null;

interface HistoryState {
  layers: StoryLayer[];
  strokes: Stroke[];
  mediaSettings: MediaSettings;
}

const DEFAULT_MEDIA_SETTINGS: MediaSettings = {
  filter: "", brightness: 100, contrast: 100, saturation: 100,
  objectFit: "contain", backgroundColor: "#000000", scale: 1, rotation: 0, x: 0, y: 0
};

const ALLOWED_STORY_VIDEO_TYPES = new Set([
  "video/mp4",
  "video/quicktime",
  "video/webm",
]);
const MAX_COMPOSITE_VIDEO_BYTES = 3_500_000; // 3.5 MB decimal (matches /api/video-composite)
const MAX_COMPOSITE_OVERLAY_BYTES = 700_000; // 700 KB decimal (matches /api/video-composite)
const MAX_COMPOSITE_TOTAL_BYTES = 4_200_000; // 4.2 MB combined ceiling leaving ~300 KB multipart headroom under 4.5 MB
const MAX_PLAIN_VIDEO_BYTES = 4_200_000; // 4.2 MB decimal (safely under Vercel 4.5 MB limit and /api/upload 4.5 MiB cap)

async function cleanupUploadedMedia(url?: string, deleteToken?: string) {
  if (!url || !deleteToken) return;
  try {
    await fetch("/api/upload", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, deleteToken }),
    });
  } catch (cleanupErr) {
    console.error("Failed to clean up orphaned media", cleanupErr);
  }
}

const emptySubscribe = () => () => {};

export function StoryEditor({ isOpen, onClose }: StoryEditorProps) {
  const { data: session } = useSession();
  const isMounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [activeTool, setActiveTool] = useState<Tool>(null);
  const [showDiscardDialog, setShowDiscardDialog] = useState(false);
  const [showAudioPicker, setShowAudioPicker] = useState(false);
  const [selectedAudio, setSelectedAudio] = useState<SelectedAudioState | null>(null);
  const [originalAudioMuted, setOriginalAudioMuted] = useState(false);
  
  // Phase 4 Architecture: Extended State
  const [layers, setLayers] = useState<StoryLayer[]>([]);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [mediaSettings, setMediaSettings] = useState<MediaSettings>(DEFAULT_MEDIA_SETTINGS);
  
  const [drawColor, setDrawColor] = useState("#ffffff");
  const [drawSize, setDrawSize] = useState(5);
  const [isEraser, setIsEraser] = useState(false);
  
  const [activeLayerId, setActiveLayerId] = useState<string | null>(null);
  
  const [history, setHistory] = useState<HistoryState[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [isPublishing, setIsPublishing] = useState(false);
  const router = useRouter();

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (selectedFile) {
      const url = URL.createObjectURL(selectedFile);
      setPreviewUrl(url);
      setOriginalAudioMuted(false);
      
      // Reset state for new media
      setLayers([]);
      setStrokes([]);
      setMediaSettings(DEFAULT_MEDIA_SETTINGS);
      setHistory([{ layers: [], strokes: [], mediaSettings: DEFAULT_MEDIA_SETTINGS }]);
      setHistoryIndex(0);
      setIsPublishing(false);
      
      return () => URL.revokeObjectURL(url);
    } else {
      setPreviewUrl(null);
    }
  }, [selectedFile]);

  // Clean up state when closing completely
  useEffect(() => {
    if (!isOpen) {
      setSelectedFile(null);
      setActiveTool(null);
      setShowDiscardDialog(false);
      setIsPublishing(false);
    }
  }, [isOpen]);

  // Lock body and html scroll to prevent page scroll while editor is open
  useEffect(() => {
    if (isOpen) {
      const originalBodyOverflow = document.body.style.overflow;
      const originalHtmlOverflow = document.documentElement.style.overflow;
      
      document.body.style.overflow = "hidden";
      document.documentElement.style.overflow = "hidden";
      
      return () => {
        document.body.style.overflow = originalBodyOverflow;
        document.documentElement.style.overflow = originalHtmlOverflow;
      };
    }
  }, [isOpen]);

  const handleClose = () => {
    if (isPublishing) return;
    if (selectedFile) {
      setShowDiscardDialog(true);
    } else {
      onClose();
    }
  };

  const confirmDiscard = () => {
    setShowDiscardDialog(false);
    onClose();
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const mimeType = file.type.split(";")[0].trim().toLowerCase();
    if (mimeType.startsWith("video/")) {
      if (!ALLOWED_STORY_VIDEO_TYPES.has(mimeType)) {
        toast.error("Unsupported video format. Use MP4, MOV, or WebM.");
        e.target.value = "";
        return;
      }
      if (file.size > MAX_PLAIN_VIDEO_BYTES) {
        toast.error("Video must be 4.2 MB or smaller.");
        e.target.value = "";
        return;
      }
    }

    setSelectedFile(file);
  };

  const handleAddToStory = async () => {
    if (!selectedFile || isPublishing) return;
    setIsPublishing(true);
    setActiveLayerId(null); // Deselect layers to remove UI outlines

    // Give React a tick to un-render the dashed active border
    await new Promise(r => setTimeout(r, 100));

    let finalFile = selectedFile;
    const isVideo = selectedFile.type.startsWith("video/");

    try {
      if (!isVideo) {
        // Image: Composite everything using html-to-image
        const exportContainer = document.getElementById("story-export-canvas");
        if (!exportContainer) throw new Error("Could not find canvas container");

        const blob = await toBlob(exportContainer, {
          pixelRatio: 2, // Retain high quality
          backgroundColor: mediaSettings.backgroundColor || "#000000"
        });

        if (!blob) throw new Error("Canvas to blob conversion failed");
        
        finalFile = new File([blob], "story_export.jpg", { type: "image/jpeg" });
      } else {
        const videoMime = finalFile.type.split(";")[0].trim().toLowerCase();
        if (!ALLOWED_STORY_VIDEO_TYPES.has(videoMime)) {
          throw new Error("Unsupported video format. Use MP4, MOV, or WebM.");
        }

        const hasEdits = layers.length > 0 || strokes.length > 0;
        const isPlainContainVideo = !hasEdits && mediaSettings.objectFit === "contain";

        let uploadedUrl: string;
        let uploadedDeleteToken: string | undefined;

        if (isPlainContainVideo) {
          if (finalFile.size > MAX_PLAIN_VIDEO_BYTES) {
            throw new Error("Video must be 4.2 MB or smaller.");
          }

          const formData = new FormData();
          formData.append("file", finalFile);

          const uploadRes = await fetch("/api/upload", { method: "POST", body: formData });
          const uploadData = await uploadRes.json().catch(() => null);

          if (
            !uploadRes.ok ||
            !uploadData?.success ||
            uploadData.type !== "VIDEO" ||
            typeof uploadData.url !== "string" ||
            !uploadData.url
          ) {
            if (uploadRes.status === 413) {
              throw new Error("Video is too large to upload. Please choose a smaller video.");
            }
            throw new Error(uploadData?.error || "Video upload failed.");
          }

          uploadedUrl = uploadData.url;
          uploadedDeleteToken =
            typeof uploadData.deleteToken === "string" ? uploadData.deleteToken : undefined;
        } else {
          if (finalFile.size > MAX_COMPOSITE_VIDEO_BYTES) {
            throw new Error(
              "Edited or cropped story videos must be 3.5 MB or smaller."
            );
          }

          // Phase 5B.3.2: Client Overlay Extraction & Compositing
          // We need a transparent PNG of all text, stickers, and drawings to send to the server for compositing.
          const exportContainer = document.getElementById("story-export-canvas");
          if (!exportContainer) throw new Error("Could not find canvas container");

          let overlayBlob: Blob | null = null;

          if (hasEdits) {
            const videoEl = exportContainer.querySelector("video");
            const originalVisibility = videoEl ? videoEl.style.visibility : "";

            try {
              if (videoEl) videoEl.style.visibility = "hidden";

              const targetWidth = 1080;
              const currentWidth = exportContainer.clientWidth || targetWidth;
              const scaleRatio = targetWidth / currentWidth;

              overlayBlob = await toBlob(exportContainer, {
                pixelRatio: scaleRatio,
                backgroundColor: "rgba(0,0,0,0)",
              });

              if (!overlayBlob) throw new Error("Canvas to overlay blob conversion failed");
              if (overlayBlob.size > MAX_COMPOSITE_OVERLAY_BYTES) {
                throw new Error("Story edits overlay is too large (max 700 KB). Please simplify drawings or stickers.");
              }
              if (finalFile.size + overlayBlob.size > MAX_COMPOSITE_TOTAL_BYTES) {
                throw new Error("Combined video and story edits exceed the 4.2 MB upload limit.");
              }
            } finally {
              if (videoEl) videoEl.style.visibility = originalVisibility;
            }
          }

          const formData = new FormData();
          formData.append("video", finalFile);
          if (hasEdits && overlayBlob) {
            formData.append("overlay", overlayBlob, "overlay.png");
          }
          formData.append(
            "metadata",
            JSON.stringify({
              objectFit: mediaSettings.objectFit,
              backgroundColor: mediaSettings.backgroundColor,
              hasEdits,
            })
          );

          const uploadRes = await fetch("/api/video-composite", { method: "POST", body: formData });

          let uploadData: { success?: boolean; url?: string; error?: string; deleteToken?: string } | null = null;
          try {
            uploadData = await uploadRes.json();
          } catch {
            if (uploadRes.status === 413) {
              throw new Error("Video is too large to upload. Please choose a smaller video.");
            }
            throw new Error("Unable to post video Story. Please try again.");
          }

          if (!uploadRes.ok || !uploadData?.success || typeof uploadData.url !== "string" || !uploadData.url) {
            throw new Error(uploadData?.error || "Video composite failed");
          }

          uploadedUrl = uploadData.url;
          uploadedDeleteToken =
            typeof uploadData.deleteToken === "string" ? uploadData.deleteToken : undefined;
        }

        const audioPayload = selectedAudio ? {
          audioTrackId: selectedAudio.audioTrackId,
          audioStartTime: selectedAudio.audioStartTime,
          audioEndTime: selectedAudio.audioEndTime,
          musicVolume: selectedAudio.musicVolume,
          originalVolume: selectedAudio.originalVolume,
          musicMuted: selectedAudio.musicMuted,
          originalAudioMuted: selectedAudio.originalAudioMuted,
          fadeIn: selectedAudio.fadeIn,
          fadeOut: selectedAudio.fadeOut
        } : {
          originalAudioMuted: originalAudioMuted,
          originalVolume: 1.0,
        };

        // Step 2: Create DB Record for video (with orphan cleanup on failure)
        try {
          const storyRes = await fetch("/api/stories", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              mediaUrl: uploadedUrl,
              type: "VIDEO",
              ...audioPayload,
            }),
          });

          const storyData = await storyRes.json().catch(() => null);
          if (!storyRes.ok || !storyData?.success) {
            throw new Error(storyData?.error?.message || "Failed to save story");
          }
        } catch (storyErr: unknown) {
          await cleanupUploadedMedia(uploadedUrl, uploadedDeleteToken);
          throw storyErr;
        }
      }

      if (!isVideo) {
        // Step 1: Upload the image file
        const formData = new FormData();
        formData.append("file", finalFile);

        const uploadRes = await fetch("/api/upload", { method: "POST", body: formData });
        const uploadData = await uploadRes.json();
        
        if (!uploadRes.ok || !uploadData.success) {
          throw new Error(uploadData.error || "Upload failed");
        }

        const audioPayload = selectedAudio ? {
          audioTrackId: selectedAudio.audioTrackId,
          audioStartTime: selectedAudio.audioStartTime,
          audioEndTime: selectedAudio.audioEndTime,
          musicVolume: selectedAudio.musicVolume,
          originalVolume: selectedAudio.originalVolume,
          musicMuted: selectedAudio.musicMuted,
          originalAudioMuted: selectedAudio.originalAudioMuted,
          fadeIn: selectedAudio.fadeIn,
          fadeOut: selectedAudio.fadeOut
        } : {};

        // Step 2: Create DB Record for image
        const storyRes = await fetch("/api/stories", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mediaUrl: uploadData.url,
            type: uploadData.type,
            ...audioPayload
          })
        });

        const storyData = await storyRes.json();
        if (!storyRes.ok || !storyData.success) {
          // Clean up the orphaned upload if DB fails using the secure token
          await cleanupUploadedMedia(uploadData.url, uploadData.deleteToken);
          throw new Error(storyData.error?.message || "Failed to save story");
        }
      }

      // Success
      toast.success("Story published successfully!");
      router.refresh(); // Refresh Feed/Tray
      onClose(); // Close editor
    } catch (error) {
        console.error("Story publish failed:", error);
        toast.error("Failed to publish story: " + (error instanceof Error ? error.message : "Unknown error"));
      } finally {
        setIsPublishing(false);
      }
  };

  // Undo / Redo Architecture
  const saveHistoryState = (newLayers: StoryLayer[], newStrokes: Stroke[], newMedia: MediaSettings) => {
    const newState = { layers: newLayers, strokes: newStrokes, mediaSettings: newMedia };
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push(newState);
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
  };

  const handleLayerUpdate = (id: string, updates: Partial<StoryLayer>) => {
    setLayers(prev => {
      const updated = prev.map(l => l.id === id ? { ...l, ...updates } : l);
      saveHistoryState(updated, strokes, mediaSettings);
      return updated;
    });
  };

  const handleDeleteLayer = (id: string) => {
    setLayers(prev => {
      const updated = prev.filter(l => l.id !== id);
      saveHistoryState(updated, strokes, mediaSettings);
      return updated;
    });
    setActiveLayerId(null);
  };

  const handleAddText = () => {
    const newLayer: StoryLayer = {
      id: Math.random().toString(),
      type: "text",
      content: "New Text",
      x: 0, y: 0, scale: 1, rotation: 0,
      color: "#ffffff"
    };
    const newLayers = [...layers, newLayer];
    setLayers(newLayers);
    setActiveLayerId(newLayer.id);
    saveHistoryState(newLayers, strokes, mediaSettings);
  };

  const handleAddSticker = (emoji: string) => {
    const newLayer: StoryLayer = {
      id: Math.random().toString(),
      type: "sticker",
      content: emoji,
      x: 0, y: 0, scale: 1, rotation: 0
    };
    const newLayers = [...layers, newLayer];
    setLayers(newLayers);
    setActiveLayerId(newLayer.id);
    saveHistoryState(newLayers, strokes, mediaSettings);
  };

  const handleUndo = () => {
    if (historyIndex > 0) {
      const newIndex = historyIndex - 1;
      setHistoryIndex(newIndex);
      setLayers(history[newIndex].layers);
      setStrokes(history[newIndex].strokes);
      setMediaSettings(history[newIndex].mediaSettings);
    }
  };

  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      const newIndex = historyIndex + 1;
      setHistoryIndex(newIndex);
      setLayers(history[newIndex].layers);
      setStrokes(history[newIndex].strokes);
      setMediaSettings(history[newIndex].mediaSettings);
    }
  };
  
  // Close tool panel and snapshot media settings if they changed
  const handleCloseTool = () => {
    setActiveTool(null);
    saveHistoryState(layers, strokes, mediaSettings);
  };

  if (!isOpen || !isMounted) return null;

  const activeLayer = layers.find(l => l.id === activeLayerId) || null;

  return createPortal(
    <div className="fixed inset-0 h-[100dvh] w-full overflow-hidden z-[60] bg-black text-white flex flex-col sm:p-4">
      {/* Mobile-first full screen, on desktop we can center it in a container */}
      <div className="flex-1 min-h-0 w-full max-w-md mx-auto bg-zinc-950 sm:rounded-2xl sm:border sm:border-white/10 overflow-hidden relative flex flex-col shadow-2xl">
        
        {/* HEADER */}
        <div className="flex-shrink-0 z-20 flex justify-between items-center px-4 py-2 pt-[max(0.75rem,env(safe-area-inset-top,0px))] sm:py-3 bg-gradient-to-b from-black/80 to-transparent">
          <div className="flex gap-4">
            <button onClick={handleClose} className="p-2 bg-black/40 hover:bg-black/60 rounded-full backdrop-blur-sm transition-colors">
              <X className="h-6 w-6 text-white" />
            </button>
          </div>
          
          {selectedFile && (
            <div className="flex gap-2">
              <button onClick={handleUndo} disabled={historyIndex <= 0} className="p-2 bg-black/40 disabled:opacity-30 rounded-full backdrop-blur-sm">
                <Undo className="h-5 w-5 text-white" />
              </button>
              <button onClick={handleRedo} disabled={historyIndex >= history.length - 1} className="p-2 bg-black/40 disabled:opacity-30 rounded-full backdrop-blur-sm">
                <Redo className="h-5 w-5 text-white" />
              </button>
            </div>
          )}
        </div>

        {/* MEDIA PREVIEW AREA */}
        <div className="flex-1 min-h-0 relative flex flex-col bg-zinc-900 justify-center items-center overflow-hidden px-2 sm:px-4">
          {!selectedFile ? (
            <div className="text-center p-6 space-y-6">
              <div className="w-24 h-24 bg-zinc-800 rounded-full mx-auto flex items-center justify-center border-4 border-zinc-700 shadow-xl">
                <ImageIcon className="h-10 w-10 text-white/50" />
              </div>
              <div>
                <h2 className="text-xl font-bold mb-2">Create Story</h2>
                <p className="text-sm text-white/50 mb-6 max-w-xs mx-auto">Share a photo or video that disappears after 24 hours.</p>
              </div>
              <div className="relative w-full overflow-hidden rounded-full group">
                <Button 
                  type="button"
                  tabIndex={-1}
                  className="bg-blue-500 group-hover:bg-blue-600 rounded-full px-8 py-6 font-bold shadow-lg text-md w-full pointer-events-none transition-colors"
                >
                  Add photo or video
                </Button>
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  onChange={handleFileSelect} 
                  onClick={(e) => { (e.target as HTMLInputElement).value = ""; }}
                  accept="image/*,video/*" 
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full z-10" 
                  aria-label="Add photo or video"
                />
              </div>
            </div>
          ) : (
            <StoryCanvas 
              file={selectedFile}
              originalAudioMuted={originalAudioMuted}
              onToggleOriginalAudioMute={() => {
                const newValue = !originalAudioMuted;
                setOriginalAudioMuted(newValue);
                if (selectedAudio) {
                  setSelectedAudio({ ...selectedAudio, originalAudioMuted: newValue });
                }
              }}
              previewUrl={previewUrl!}
              layers={layers}
              setLayers={setLayers}
              strokes={strokes}
              setStrokes={(newStrokes) => {
                setStrokes(newStrokes);
                if (typeof newStrokes !== "function") {
                  saveHistoryState(layers, newStrokes as Stroke[], mediaSettings);
                }
              }}
              isDrawingMode={activeTool === "draw"}
              drawColor={drawColor}
              drawSize={drawSize}
              isEraser={isEraser}
              onLayerUpdate={handleLayerUpdate}
              activeLayerId={activeLayerId}
              setActiveLayerId={setActiveLayerId}
              mediaSettings={mediaSettings}
              setMediaSettings={setMediaSettings}
              isCropMode={activeTool === "crop"}
            />
          )}

          {/* RIGHT-SIDE VERTICAL TOOL RAIL */}
          {selectedFile && !activeTool && (
            <div className="absolute right-2 sm:right-3 top-4 z-30 flex flex-col items-center gap-1.5 sm:gap-2 max-h-[85%] overflow-y-auto no-scrollbar pointer-events-auto">
              <ToolButton icon={<Type />} label="Text" onClick={() => { setActiveTool("text"); if (!activeLayerId && layers.length === 0) handleAddText(); }} />
              <ToolButton icon={<Music />} label="Audio" onClick={() => {
                if (!selectedAudio) {
                  setShowAudioPicker(true);
                } else {
                  setActiveTool("audio");
                }
              }} />
              <ToolButton icon={<Sticker />} label="Sticker" onClick={() => setActiveTool("sticker")} />
              <ToolButton icon={<Wand2 />} label="Filter" onClick={() => setActiveTool("filter")} />
              <ToolButton icon={<SlidersHorizontal />} label="Edit" onClick={() => setActiveTool("edit")} />
              <ToolButton icon={<Crop />} label="Ratio" onClick={() => setActiveTool("crop")} />
              <ToolButton icon={<PenTool />} label="Draw" onClick={() => setActiveTool("draw")} />
            </div>
          )}

          {/* ACTIVE TOOL PANEL OVERLAY */}
          {activeTool && selectedFile && (
            <div className="absolute inset-x-2 sm:inset-x-0 bottom-2 sm:bottom-0 h-[60dvh] max-h-[450px] bg-zinc-950/95 backdrop-blur-xl border border-white/10 sm:border-b-0 rounded-3xl sm:rounded-b-none p-4 sm:p-6 shadow-2xl flex flex-col animate-in slide-in-from-bottom-8 duration-300 z-50 pointer-events-auto">
              <div className="flex justify-between items-center mb-4 shrink-0">
                <h3 className="text-lg font-bold capitalize">{activeTool} Tool</h3>
                <div className="flex gap-2">
                  {activeTool === "text" && <Button size="sm" variant="secondary" onClick={handleAddText}>+ Add Text</Button>}
                  <button onClick={handleCloseTool} className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 transition-colors text-sm font-medium text-white">
                    <Check className="h-4 w-4" />
                    <span>Done</span>
                  </button>
                </div>
              </div>
              
              <div className="flex-1 min-h-0 flex flex-col w-full overflow-hidden">
                {activeTool === "text" && <TextToolPanel activeLayer={activeLayer} onUpdateLayer={handleLayerUpdate} onDeleteLayer={handleDeleteLayer} />}
                {activeTool === "sticker" && <StickerToolPanel activeLayer={activeLayer} onAddSticker={handleAddSticker} onDeleteLayer={handleDeleteLayer} />}
                {activeTool === "draw" && <DrawToolPanel drawColor={drawColor} setDrawColor={setDrawColor} drawSize={drawSize} setDrawSize={setDrawSize} isEraser={isEraser} setIsEraser={setIsEraser} onClear={() => { setStrokes([]); saveHistoryState(layers, [], mediaSettings); }} />}
                {activeTool === "filter" && <FilterToolPanel settings={mediaSettings} setSettings={setMediaSettings} />}
                {activeTool === "edit" && <EditToolPanel settings={mediaSettings} setSettings={setMediaSettings} />}
                {activeTool === "crop" && <CropToolPanel settings={mediaSettings} setSettings={setMediaSettings} />}
                {activeTool === "audio" && (
                  <AudioToolPanel 
                    selectedAudio={selectedAudio} 
                    onUpdateAudio={(updates) => {
                      setSelectedAudio(prev => prev ? { ...prev, ...updates } : null);
                      if (updates.originalAudioMuted !== undefined) {
                        setOriginalAudioMuted(updates.originalAudioMuted);
                      }
                    }}
                    onReplace={() => setShowAudioPicker(true)}
                    onRemove={() => setSelectedAudio(null)}
                    isVideo={selectedFile?.type.startsWith("video/") || false}
                  />
                )}
              </div>
            </div>
          )}
        </div>

        {/* BOTTOM PUBLISH BAR */}
        {selectedFile && !activeTool && (
          <div className="flex-shrink-0 bg-gradient-to-t from-black via-black/95 to-transparent pt-2 pb-[max(1rem,env(safe-area-inset-bottom,0px))] sm:pb-5 px-4 z-20 flex items-center justify-center">
            <Button
              disabled={isPublishing}
              onClick={handleAddToStory}
              className="w-full bg-blue-500 hover:bg-blue-600 active:scale-[0.99] text-white font-bold rounded-full py-5 sm:py-6 text-sm sm:text-base shadow-[0_0_20px_rgba(59,130,246,0.35)] shrink-0 flex items-center justify-center gap-2.5"
            >
              {isPublishing ? (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  Sharing to Your Story...
                </>
              ) : (
                <>
                  <div className="relative flex items-center justify-center">
                    <Avatar className="h-6 w-6 border border-white/60">
                      <AvatarImage src={session?.user?.image || ""} className="object-cover" />
                      <AvatarFallback className="bg-zinc-800 text-[10px] text-white font-semibold">
                        {session?.user?.name?.[0]?.toUpperCase() || "U"}
                      </AvatarFallback>
                    </Avatar>
                    <div className="absolute -bottom-1 -right-1 bg-white text-blue-600 rounded-full p-0.5 shadow-sm">
                      <Plus className="h-2 w-2 stroke-[3]" />
                    </div>
                  </div>
                  <span>Your Story</span>
                </>
              )}
            </Button>
          </div>
        )}
      </div>

      <AudioPickerModal 
        isOpen={showAudioPicker}
        onClose={() => setShowAudioPicker(false)}
        onSelect={(track) => {
          setSelectedAudio({
            audioTrackId: track.id,
            audioTrack: track,
            audioStartTime: 0,
            audioEndTime: track.duration,
            musicVolume: 1,
            originalVolume: 1,
            musicMuted: false,
            originalAudioMuted: false,
            fadeIn: false,
            fadeOut: false
          });
          setShowAudioPicker(false);
          setActiveTool("audio");
        }}
      />

      {/* DISCARD DIALOG */}
      <Dialog open={showDiscardDialog} onOpenChange={setShowDiscardDialog}>
        <DialogContent className="sm:max-w-md bg-zinc-900 border-white/10 rounded-2xl text-white">
          <DialogTitle className="text-xl">Discard story?</DialogTitle>
          <DialogDescription className="text-white/60">
            If you go back now, you will lose your selected media and edits.
          </DialogDescription>
          <div className="flex justify-end gap-3 mt-4">
            <Button variant="ghost" onClick={() => setShowDiscardDialog(false)} className="hover:bg-white/5">
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDiscard} className="bg-red-500 hover:bg-red-600">
              Discard
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>,
    document.body
  );
}

function ToolButton({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex flex-col items-center gap-0.5 p-1 min-w-[44px] shrink-0 group transition-transform active:scale-90"
    >
      <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-full bg-black/50 backdrop-blur-md flex items-center justify-center border border-white/15 text-white shadow-lg group-hover:bg-white/20 group-hover:border-white/30 transition-colors">
        {React.cloneElement(icon as React.ReactElement<{ className?: string }>, { className: "h-4 w-4 sm:h-5 sm:w-5 text-white drop-shadow-md" })}
      </div>
      <span className="text-[9px] font-medium text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)] tracking-tight">
        {label}
      </span>
    </button>
  );
}

