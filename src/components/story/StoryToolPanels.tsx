import { AudioTrack } from "./AudioPickerModal";
import { Slider } from "@/components/ui/slider";
import { Music2 } from "lucide-react";
import React from "react";
import { Button } from "@/components/ui/button";
import { StoryLayer, Stroke, MediaSettings } from "./StoryCanvas";
import { Trash2, Eraser, RotateCcw, Type, AlignLeft, AlignCenter, AlignRight, Music } from "lucide-react";
import EmojiPicker, { Theme } from "emoji-picker-react";

// --- TEXT TOOL PANEL ---
export function TextToolPanel({ 
  activeLayer, 
  onUpdateLayer, 
  onDeleteLayer 
}: { 
  activeLayer: StoryLayer | null, 
  onUpdateLayer: (id: string, updates: Partial<StoryLayer>) => void,
  onDeleteLayer: (id: string) => void
}) {
  if (!activeLayer || activeLayer.type !== "text") return (
    <div className="flex-1 flex flex-col items-center justify-center p-4">
      <p className="text-white/60 mb-4 text-center">Tap 'Add Text' to create a new layer, or select an existing text layer on the canvas to edit it.</p>
    </div>
  );

  const colors = ["#ffffff", "#000000", "#ef4444", "#3b82f6", "#22c55e", "#eab308", "#a855f7", "#ec4899"];

  return (
    <div className="flex-1 flex flex-col w-full gap-4 overflow-y-auto no-scrollbar">
      <input 
        type="text" 
        value={activeLayer.content} 
        onChange={(e) => onUpdateLayer(activeLayer.id, { content: e.target.value })}
        className="w-full bg-black/50 border border-white/20 rounded-xl p-4 text-white placeholder-white/50 focus:outline-none focus:border-white/50 text-xl"
        placeholder="Type something..."
        autoFocus
      />

      <div className="flex items-center gap-2">
        <span className="text-xs text-white/50 w-12">Color</span>
        <div className="flex gap-2 overflow-x-auto no-scrollbar py-2">
          {colors.map(c => (
            <button 
              key={c} 
              onClick={() => onUpdateLayer(activeLayer.id, { color: c })}
              className={`w-8 h-8 rounded-full border-2 flex-shrink-0 ${activeLayer.color === c ? 'border-white' : 'border-transparent'}`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <span className="text-xs text-white/50 w-12">Size</span>
        <Slider 
          value={[activeLayer.scale * 100]} 
          min={50} max={300} step={1}
          onValueChange={(val) => onUpdateLayer(activeLayer.id, { scale: val[0] / 100 })}
          className="flex-1"
        />
      </div>

      <div className="flex items-center gap-2">
        <span className="text-xs text-white/50 w-12">Rotate</span>
        <Slider 
          value={[activeLayer.rotation]} 
          min={-180} max={180} step={1}
          onValueChange={(val) => onUpdateLayer(activeLayer.id, { rotation: val[0] })}
          className="flex-1"
        />
      </div>

      <Button variant="destructive" onClick={() => onDeleteLayer(activeLayer.id)} className="mt-auto w-full gap-2">
        <Trash2 className="h-4 w-4" /> Delete Layer
      </Button>
    </div>
  );
}


// --- STICKER TOOL PANEL ---
export function StickerToolPanel({ 
  onAddSticker,
  activeLayer,
  onDeleteLayer
}: { 
  onAddSticker: (emoji: string) => void,
  activeLayer: StoryLayer | null,
  onDeleteLayer: (id: string) => void
}) {


  return (
    <div className="flex-1 flex flex-col w-full min-h-0">
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col w-full">
        <EmojiPicker 
          theme={Theme.DARK} 
          onEmojiClick={(emojiData) => onAddSticker(emojiData.emoji)} 
          width="100%"
          height="100%"
          style={{ backgroundColor: 'transparent', borderColor: 'rgba(255,255,255,0.1)' }}
        />
      </div>
      
      {activeLayer && activeLayer.type === "sticker" && (
        <div className="pt-4 shrink-0">
          <Button variant="destructive" onClick={() => onDeleteLayer(activeLayer.id)} className="w-full gap-2">
            <Trash2 className="h-4 w-4" /> Delete Selected Sticker
          </Button>
        </div>
      )}
    </div>
  );
}


// --- DRAW TOOL PANEL ---
export function DrawToolPanel({
  drawColor, setDrawColor,
  drawSize, setDrawSize,
  isEraser, setIsEraser,
  onClear
}: {
  drawColor: string, setDrawColor: (c: string) => void,
  drawSize: number, setDrawSize: (s: number) => void,
  isEraser: boolean, setIsEraser: (e: boolean) => void,
  onClear: () => void
}) {
  const colors = ["#ffffff", "#000000", "#ef4444", "#3b82f6", "#22c55e", "#eab308", "#a855f7", "#ec4899"];

  return (
    <div className="flex-1 flex flex-col w-full gap-6">
      <div className="flex items-center gap-2">
        <span className="text-xs text-white/50 w-16">Brush Size</span>
        <Slider 
          value={[drawSize]} 
          min={1} max={50} step={1}
          onValueChange={(val) => setDrawSize(val[0])}
          className="flex-1"
        />
      </div>

      <div className="flex items-center gap-2">
        <span className="text-xs text-white/50 w-16">Color</span>
        <div className="flex gap-2 overflow-x-auto no-scrollbar py-2">
          {colors.map(c => (
            <button 
              key={c} 
              onClick={() => { setDrawColor(c); setIsEraser(false); }}
              className={`w-8 h-8 rounded-full border-2 flex-shrink-0 ${drawColor === c && !isEraser ? 'border-white' : 'border-transparent'}`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </div>

      <div className="flex gap-4 mt-auto">
        <Button 
          variant={isEraser ? "default" : "secondary"} 
          onClick={() => setIsEraser(!isEraser)} 
          className="flex-1 gap-2"
        >
          <Eraser className="h-4 w-4" /> {isEraser ? "Eraser Active" : "Eraser"}
        </Button>
        <Button variant="destructive" onClick={onClear} className="flex-1 gap-2">
          <Trash2 className="h-4 w-4" /> Clear All
        </Button>
      </div>
    </div>
  );
}


// --- FILTER TOOL PANEL ---
export function FilterToolPanel({
  settings, setSettings
}: {
  settings: MediaSettings, setSettings: React.Dispatch<React.SetStateAction<MediaSettings>>
}) {
  const filters = [
    { name: "Normal", value: "" },
    { name: "Clarendon", value: "contrast(1.2) saturate(1.3)" },
    { name: "Gingham", value: "brightness(1.05) hue-rotate(350deg)" },
    { name: "Moon", value: "grayscale(1) contrast(1.1) brightness(1.1)" },
    { name: "Sepia", value: "sepia(1)" }
  ];

  return (
    <div className="flex-1 flex flex-col w-full">
      <div className="flex gap-4 overflow-x-auto p-2 no-scrollbar">
        {filters.map(f => (
          <button 
            key={f.name}
            onClick={() => setSettings(s => ({ ...s, filter: f.value }))}
            className={`flex flex-col items-center gap-2 flex-shrink-0 group`}
          >
            <div className={`w-16 h-24 bg-zinc-800 rounded-lg border-2 ${settings.filter === f.value ? 'border-blue-500' : 'border-transparent group-hover:border-white/30'} flex items-center justify-center overflow-hidden`}>
               <span className="text-xs text-white/50">{f.name}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}


// --- EDIT TOOL PANEL ---
export function EditToolPanel({
  settings, setSettings
}: {
  settings: MediaSettings, setSettings: React.Dispatch<React.SetStateAction<MediaSettings>>
}) {
  return (
    <div className="flex-1 flex flex-col w-full gap-6">
      <div className="flex flex-col gap-2">
        <div className="flex justify-between text-xs text-white/50">
          <span>Brightness</span>
          <span>{settings.brightness}%</span>
        </div>
        <Slider 
          value={[settings.brightness]} 
          min={0} max={200} step={1}
          onValueChange={(val) => setSettings(s => ({ ...s, brightness: val[0] }))}
        />
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex justify-between text-xs text-white/50">
          <span>Contrast</span>
          <span>{settings.contrast}%</span>
        </div>
        <Slider 
          value={[settings.contrast]} 
          min={0} max={200} step={1}
          onValueChange={(val) => setSettings(s => ({ ...s, contrast: val[0] }))}
        />
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex justify-between text-xs text-white/50">
          <span>Saturation</span>
          <span>{settings.saturation}%</span>
        </div>
        <Slider 
          value={[settings.saturation]} 
          min={0} max={200} step={1}
          onValueChange={(val) => setSettings(s => ({ ...s, saturation: val[0] }))}
        />
      </div>

      <Button variant="secondary" onClick={() => setSettings(s => ({ ...s, brightness: 100, contrast: 100, saturation: 100 }))} className="mt-auto gap-2">
        <RotateCcw className="h-4 w-4" /> Reset Adjustments
      </Button>
    </div>
  );
}


// --- CROP TOOL PANEL ---
export function CropToolPanel({
  settings, setSettings
}: {
  settings: MediaSettings, setSettings: React.Dispatch<React.SetStateAction<MediaSettings>>
}) {
  return (
    <div className="flex-1 flex flex-col w-full gap-6">
      <div className="flex justify-center gap-4 bg-white/5 p-1 rounded-xl">
        <button 
          onClick={() => setSettings(s => ({ ...s, objectFit: "cover", scale: 1, x: 0, y: 0 }))}
          className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${settings.objectFit === 'cover' ? 'bg-white text-black' : 'text-white/70 hover:bg-white/10'}`}
        >
          Fill (9:16)
        </button>
        <button 
          onClick={() => setSettings(s => ({ ...s, objectFit: "contain", scale: 1, x: 0, y: 0 }))}
          className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${settings.objectFit === 'contain' ? 'bg-white text-black' : 'text-white/70 hover:bg-white/10'}`}
        >
          Fit Original
        </button>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex justify-between text-xs text-white/50">
          <span>Zoom</span>
          <span>{settings.scale.toFixed(1)}x</span>
        </div>
        <Slider 
          value={[settings.scale * 100]} 
          min={10} max={300} step={1}
          onValueChange={(val) => setSettings(s => ({ ...s, scale: val[0] / 100 }))}
        />
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex justify-between text-xs text-white/50">
          <span>Rotate Media</span>
          <span>{settings.rotation}Â°</span>
        </div>
        <Slider 
          value={[settings.rotation]} 
          min={-180} max={180} step={1}
          onValueChange={(val) => setSettings(s => ({ ...s, rotation: val[0] }))}
        />
      </div>

      <p className="text-xs text-center text-white/40">You can also drag the media directly on the canvas to reposition it.</p>
    </div>
  );
}


// --- AUDIO TOOL PANEL ---

export interface SelectedAudioState {
  audioTrackId: string;
  audioTrack?: AudioTrack;
  audioStartTime: number;
  audioEndTime: number;
  musicVolume: number;
  originalVolume: number;
  musicMuted: boolean;
  originalAudioMuted: boolean;
  fadeIn: boolean;
  fadeOut: boolean;
}

interface AudioToolPanelProps {
  selectedAudio: SelectedAudioState | null;
  onUpdateAudio: (updates: Partial<SelectedAudioState>) => void;
  onReplace: () => void;
  onRemove: () => void;
  isVideo: boolean;
}

export function AudioToolPanel({ selectedAudio, onUpdateAudio, onReplace, onRemove, isVideo }: AudioToolPanelProps) {
  if (!selectedAudio) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-4">
        <Music2 className="h-12 w-12 text-white/20 mb-4" />
        <h4 className="text-lg font-bold mb-2">No Music Selected</h4>
        <p className="text-white/60 mb-6 text-center text-sm">Select a track to add to your story.</p>
        <button onClick={onReplace} className="bg-white/10 hover:bg-white/20 text-white rounded-full px-6 py-2 text-sm font-medium transition-colors">
          Browse Library
        </button>
      </div>
    );
  }

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return m + ":" + (s < 10 ? "0" : "") + s;
  };

  const track = selectedAudio.audioTrack;

  return (
    <div className="flex-1 flex flex-col p-4 overflow-y-auto no-scrollbar w-full max-w-md mx-auto">
      <div className="flex items-center gap-4 bg-white/5 p-3 rounded-xl mb-6">
        <div className="h-14 w-14 bg-white/10 rounded-lg flex items-center justify-center shrink-0 overflow-hidden">
          {track?.coverUrl ? (
            <img src={track.coverUrl} alt={track?.title} className="w-full h-full object-cover" />
          ) : (
            <Music2 className="h-6 w-6 text-white/50" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-base truncate text-white">{track?.title || "Unknown Track"}</p>
          <p className="text-sm text-white/60 truncate">{track?.artist || "Unknown Artist"}</p>
        </div>
        <div className="flex flex-col gap-2 shrink-0">
          <button className="bg-white/10 hover:bg-white/20 text-white rounded-full px-3 py-1 text-[10px] transition-colors" onClick={onReplace}>Replace</button>
          <button className="bg-red-500/20 hover:bg-red-500/40 text-red-400 rounded-full px-3 py-1 text-[10px] transition-colors" onClick={onRemove}>Remove</button>
        </div>
      </div>

      <div className="mb-6 bg-white/5 p-4 rounded-xl">
        <div className="flex justify-between items-center mb-2">
          <span className="text-sm font-medium">Timeline</span>
          <span className="text-xs text-white/60">
            {formatTime(selectedAudio.audioStartTime)} - {formatTime(selectedAudio.audioEndTime)}
          </span>
        </div>
        <div className="py-2">
          <input 
            type="range" 
            min={0} 
            max={track?.duration || 100}
            value={selectedAudio.audioStartTime}
            onChange={(e) => {
              const start = parseFloat(e.target.value);
              onUpdateAudio({ 
                audioStartTime: start, 
                audioEndTime: Math.max(selectedAudio.audioEndTime, start + 1) 
              });
            }}
            className="w-full h-1 bg-white/20 rounded-lg appearance-none cursor-pointer"
          />
        </div>
      </div>

      <div className="flex flex-col gap-4 bg-white/5 p-4 rounded-xl mb-6">
        {isVideo && (
          <div className="flex flex-col gap-3">
            <div className="flex justify-between items-center">
              <span className="text-sm font-medium">Original Video Audio</span>
              <label className="flex items-center gap-2 cursor-pointer">
                <span className="text-xs text-white/50">{selectedAudio.originalAudioMuted ? 'OFF' : 'ON'}</span>
                <input type="checkbox" className="sr-only" checked={!selectedAudio.originalAudioMuted} onChange={(e) => onUpdateAudio({ originalAudioMuted: !e.target.checked })} />
                <div className={"w-8 h-4 rounded-full transition-colors relative "}>
                  <div className={"absolute top-0.5 left-0.5 w-3 h-3 bg-white rounded-full transition-transform "}></div>
                </div>
              </label>
            </div>
            {!selectedAudio.originalAudioMuted && (
              <div className="flex items-center gap-3">
                <span className="text-xs text-white/40">0%</span>
                <Slider 
                  value={[selectedAudio.originalVolume * 100]} 
                  max={100} 
                  step={1}
                  onValueChange={([val]) => onUpdateAudio({ originalVolume: val / 100 })}
                  className="flex-1"
                />
                <span className="text-xs text-white/40">100%</span>
              </div>
            )}
            <div className="h-px bg-white/10 my-1"></div>
          </div>
        )}

        <div className="flex flex-col gap-3">
          <div className="flex justify-between items-center">
            <span className="text-sm font-medium">Music</span>
            <label className="flex items-center gap-2 cursor-pointer">
              <span className="text-xs text-white/50">{selectedAudio.musicMuted ? 'OFF' : 'ON'}</span>
              <input type="checkbox" className="sr-only" checked={!selectedAudio.musicMuted} onChange={(e) => onUpdateAudio({ musicMuted: !e.target.checked })} />
              <div className={"w-8 h-4 rounded-full transition-colors relative "}>
                <div className={"absolute top-0.5 left-0.5 w-3 h-3 bg-white rounded-full transition-transform "}></div>
              </div>
            </label>
          </div>
          {!selectedAudio.musicMuted && (
            <div className="flex items-center gap-3">
              <span className="text-xs text-white/40">0%</span>
              <Slider 
                value={[selectedAudio.musicVolume * 100]} 
                max={100} 
                step={1}
                onValueChange={([val]) => onUpdateAudio({ musicVolume: val / 100 })}
                className="flex-1"
              />
              <span className="text-xs text-white/40">100%</span>
            </div>
          )}
        </div>
      </div>
      
      <div className="flex items-center justify-between bg-white/5 p-4 rounded-xl mb-4">
        <span className="text-sm font-medium">Fade In / Out</span>
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={selectedAudio.fadeIn} onChange={(e) => onUpdateAudio({ fadeIn: e.target.checked })} className="rounded bg-white/10 border-transparent text-blue-500 focus:ring-0" />
            In
          </label>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={selectedAudio.fadeOut} onChange={(e) => onUpdateAudio({ fadeOut: e.target.checked })} className="rounded bg-white/10 border-transparent text-blue-500 focus:ring-0" />
            Out
          </label>
        </div>
      </div>
    </div>
  );
}

