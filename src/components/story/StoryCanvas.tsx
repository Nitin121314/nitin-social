"use client";

import React, { useRef, useState, useEffect } from "react";
import { motion } from "framer-motion";
import { VolumeX, Volume2 } from "lucide-react";

export type LayerType = "text" | "sticker";

export interface StoryLayer {
  id: string;
  type: LayerType;
  content: string;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  color?: string;
  fontFamily?: string;
  textAlign?: "left" | "center" | "right";
  backgroundColor?: string;
}

export interface Stroke {
  color: string;
  size: number;
  points: { x: number; y: number }[];
  isEraser?: boolean;
}

export interface MediaSettings {
  filter: string;
  brightness: number;
  contrast: number;
  saturation: number;
  objectFit: "cover" | "contain";
  backgroundColor: string;
  scale: number;
  rotation: number;
  x: number;
  y: number;
}

interface StoryCanvasProps {
  file: File;
  previewUrl: string;
  layers: StoryLayer[];
  setLayers: React.Dispatch<React.SetStateAction<StoryLayer[]>>;
  strokes: Stroke[];
  setStrokes: React.Dispatch<React.SetStateAction<Stroke[]>>;
  isDrawingMode: boolean;
  drawColor: string;
  drawSize: number;
  isEraser: boolean;
  onLayerUpdate: (id: string, updates: Partial<StoryLayer>) => void;
  activeLayerId: string | null;
  setActiveLayerId: (id: string | null) => void;
  mediaSettings: MediaSettings;
  setMediaSettings: React.Dispatch<React.SetStateAction<MediaSettings>>;
  isCropMode: boolean;
  originalAudioMuted: boolean;
  onToggleOriginalAudioMute: () => void;
}

export function StoryCanvas({
  file,
  previewUrl,
  layers,
  setLayers,
  strokes,
  setStrokes,
  isDrawingMode,
  drawColor,
  drawSize,
  isEraser,
  onLayerUpdate,
  activeLayerId,
  setActiveLayerId,
  mediaSettings,
  setMediaSettings,
  isCropMode,
  originalAudioMuted,
  onToggleOriginalAudioMute
}: StoryCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawing = useRef(false);
  const currentStroke = useRef<Stroke | null>(null);

  const isVideo = file.type.startsWith("video/");
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isMuted, setIsMuted] = useState(true);

  // Attempt to initialize and sync audio state based on browser autoplay limits
  useEffect(() => {
    if (videoRef.current && isVideo) {
      if (!originalAudioMuted) {
        videoRef.current.muted = false;
        videoRef.current.volume = 1;
        videoRef.current.play().then(() => {
          setIsMuted(false);
        }).catch(() => {
          // Autoplay blocked, fallback to muted
          if (videoRef.current) {
             videoRef.current.muted = true;
             setIsMuted(true);
             videoRef.current.play().catch(()=>{});
          }
        });
      } else {
        videoRef.current.muted = true;
        setIsMuted(true);
      }
    }
  }, [originalAudioMuted, previewUrl, isVideo]);

  // Redraw all strokes when strokes change or canvas resizes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    strokes.forEach(stroke => {
      if (stroke.points.length === 0) return;
      ctx.globalCompositeOperation = stroke.isEraser ? "destination-out" : "source-over";
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.size;
      ctx.beginPath();
      ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (let i = 1; i < stroke.points.length; i++) {
        ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
      }
      ctx.stroke();
    });
    // Reset composite operation
    ctx.globalCompositeOperation = "source-over";
  }, [strokes]);

  // Drawing event handlers
  const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawingMode || !canvasRef.current) return;
    e.preventDefault();
    isDrawing.current = true;
    
    const rect = canvasRef.current.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : (e as React.MouseEvent).clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : (e as React.MouseEvent).clientY;
    
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    currentStroke.current = { color: drawColor, size: drawSize, points: [{ x, y }], isEraser };
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawingMode || !isDrawing.current || !canvasRef.current || !currentStroke.current) return;
    e.preventDefault();
    
    const rect = canvasRef.current.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : (e as React.MouseEvent).clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : (e as React.MouseEvent).clientY;
    
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    
    currentStroke.current.points.push({ x, y });

    const ctx = canvasRef.current.getContext("2d");
    if (ctx) {
      const points = currentStroke.current.points;
      if (points.length >= 2) {
        ctx.globalCompositeOperation = isEraser ? "destination-out" : "source-over";
        ctx.strokeStyle = drawColor;
        ctx.lineWidth = drawSize;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        const prev = points[points.length - 2];
        const curr = points[points.length - 1];
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(curr.x, curr.y);
        ctx.stroke();
        ctx.globalCompositeOperation = "source-over";
      }
    }
  };

  const stopDrawing = () => {
    if (!isDrawingMode || !isDrawing.current || !currentStroke.current) return;
    isDrawing.current = false;
    setStrokes(prev => [...prev, currentStroke.current!]);
    currentStroke.current = null;
  };

  const cssFilter = `${mediaSettings.filter} brightness(${mediaSettings.brightness}%) contrast(${mediaSettings.contrast}%) saturate(${mediaSettings.saturation}%)`;

  return (
    <div 
      ref={containerRef} 
      className="w-full h-full relative flex items-center justify-center overflow-hidden"
      style={{ backgroundColor: mediaSettings.backgroundColor || "#000" }}
      onClick={() => {
        if (!isDrawingMode) setActiveLayerId(null);
      }}
    >
      <div 
        id="story-export-canvas" 
        className="relative w-auto h-auto max-w-full max-h-full aspect-[9/16] overflow-hidden shadow-2xl flex items-center justify-center"
      >
        
        {/* Base Media */}
        <motion.div 
          className="absolute inset-0 w-full h-full flex items-center justify-center"
          drag={isCropMode}
          dragMomentum={false}
          initial={{ x: mediaSettings.x, y: mediaSettings.y, scale: mediaSettings.scale, rotate: mediaSettings.rotation }}
          animate={{ x: mediaSettings.x, y: mediaSettings.y, scale: mediaSettings.scale, rotate: mediaSettings.rotation }}
          onDragEnd={(_, info) => {
            if (isCropMode) {
              setMediaSettings(prev => ({ ...prev, x: prev.x + info.offset.x, y: prev.y + info.offset.y }));
            }
          }}
        >
          {isVideo ? (
            <>
              <video 
                ref={videoRef}
                src={previewUrl} 
                className="w-full h-full" 
                style={{ objectFit: mediaSettings.objectFit, filter: cssFilter }} 
                autoPlay loop playsInline
                muted={isMuted}
                onClick={(e) => {
                  if (isMuted && !originalAudioMuted) {
                    // Tap to unlock sound if browser forced mute
                    e.stopPropagation();
                    videoRef.current!.muted = false;
                    videoRef.current!.volume = 1;
                    videoRef.current!.play().catch(()=>{});
                    setIsMuted(false);
                  }
                }}
              />
              {/* Speaker Control */}
              <button
                type="button"
                className="absolute top-4 left-4 p-2.5 bg-black/50 backdrop-blur-md rounded-full z-[100] text-white hover:bg-black/70 transition-colors shadow-lg pointer-events-auto"
                aria-label={isMuted ? "Unmute video" : "Mute video"}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleOriginalAudioMute();
                  const newMuted = !originalAudioMuted; // Toggle local state optimistically
                  setIsMuted(newMuted);
                  if (videoRef.current) {
                    videoRef.current.muted = newMuted;
                    if (!newMuted) {
                      videoRef.current.volume = 1;
                      videoRef.current.play().catch(()=>{});
                    }
                  }
                }}
              >
                {isMuted ? <VolumeX className="w-5 h-5 drop-shadow-md" /> : <Volume2 className="w-5 h-5 drop-shadow-md" />}
              </button>
            </>
          ) : (
            <img 
              src={previewUrl} 
              alt="Preview" 
              className="w-full h-full" 
              style={{ objectFit: mediaSettings.objectFit, filter: cssFilter, pointerEvents: "none" }} 
            />
          )}
        </motion.div>

        {/* Drawing Canvas */}
        <canvas
          ref={canvasRef}
          className={`absolute inset-0 w-full h-full z-10 ${isDrawingMode ? "cursor-crosshair pointer-events-auto" : "pointer-events-none"}`}
          onMouseDown={startDrawing}
          onMouseMove={draw}
          onMouseUp={stopDrawing}
          onMouseLeave={stopDrawing}
          onTouchStart={startDrawing}
          onTouchMove={draw}
          onTouchEnd={stopDrawing}
        />

        {/* Draggable Layers */}
        {layers.map(layer => {
          const isActive = activeLayerId === layer.id;
          return (
            <motion.div
              key={layer.id}
              drag={!isDrawingMode && !isCropMode}
              dragMomentum={false}
              dragConstraints={containerRef}
              initial={{ x: layer.x, y: layer.y, scale: layer.scale, rotate: layer.rotation }}
              animate={{ x: layer.x, y: layer.y, scale: layer.scale, rotate: layer.rotation }}
              onDragEnd={(_, info) => {
                onLayerUpdate(layer.id, {
                  x: layer.x + info.offset.x,
                  y: layer.y + info.offset.y
                });
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                if (!isDrawingMode && !isCropMode) setActiveLayerId(layer.id);
              }}
              className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 cursor-grab active:cursor-grabbing ${isActive ? 'ring-2 ring-white ring-dashed rounded' : ''}`}
              style={{ 
                color: layer.color || "#ffffff",
                fontFamily: layer.fontFamily || "sans-serif",
                textAlign: layer.textAlign || "center",
                backgroundColor: layer.backgroundColor || "transparent",
                touchAction: "none"
              }}
            >
              {layer.type === "text" ? (
                <div 
                  className="px-4 py-2 whitespace-pre-wrap leading-tight outline-none"
                  style={{ fontSize: "2rem", textShadow: layer.backgroundColor ? "none" : "0px 2px 4px rgba(0,0,0,0.5)" }}
                >
                  {layer.content}
                </div>
              ) : (
                <div className="text-6xl select-none">
                  {layer.content}
                </div>
              )}
            </motion.div>
          );
        })}

      </div>
    </div>
  );
}
