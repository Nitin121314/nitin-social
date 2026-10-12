import React, { useState, useEffect } from "react";
import { useComposer } from "./ComposerContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { X, ChevronRight, Palette, SlidersHorizontal, Type, Trash2, ChevronLeft, ChevronRight as ChevronRightIcon, Settings2, Check } from "lucide-react";
import { FILTERS } from "./filters";

const FONTS = [
  "Arial", "Helvetica", "Times New Roman", "Courier New", "Verdana", 
  "Georgia", "Palatino", "Garamond", "Bookman", "Comic Sans MS"
];

export function PhotoEditor() {
  const { mediaItems, setMediaItems, currentMediaIndex, setCurrentMediaIndex, setStep } = useComposer();
  const currentItem = mediaItems[currentMediaIndex];
  
  const [activeTab, setActiveTab] = useState<"FILTERS" | "ADJUST" | "TEXT" | null>(null);
  const [isManagingFilters, setIsManagingFilters] = useState(false);
  const [enabledFilters, setEnabledFilters] = useState<string[]>([]);
  
  const [newText, setNewText] = useState("");
  const [selectedFont, setSelectedFont] = useState(FONTS[0]);
  const [textColor, setTextColor] = useState("#FFFFFF");
  const [textSize, setTextSize] = useState(10);
  const [textX, setTextX] = useState(50);
  const [textY, setTextY] = useState(50);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("nitin_social_enabled_filters");
      if (saved) {
        setEnabledFilters(JSON.parse(saved));
      } else {
        setEnabledFilters(FILTERS.map(f => f.name));
      }
    } catch (e) {
      setEnabledFilters(FILTERS.map(f => f.name));
    }
  }, []);

  const toggleFilter = (name: string) => {
    if (name === "Normal") return;
    setEnabledFilters(prev => {
      const next = prev.includes(name) ? prev.filter(f => f !== name) : [...prev, name];
      localStorage.setItem("nitin_social_enabled_filters", JSON.stringify(next));
      return next;
    });
  };

  const updateEditState = (updater: (draft: any) => void) => {
    setMediaItems((prev: any) => {
      const copy = [...prev];
      const item = { ...copy[currentMediaIndex] };
      const editState = { ...item.editState };
      updater(editState);
      item.editState = editState;
      copy[currentMediaIndex] = item;
      return copy;
    });
  };

  const handleAddText = () => {
    if (!newText.trim()) return;
    updateEditState((draft: any) => {
      if (!draft.textElements) draft.textElements = [];
      draft.textElements.push({
        id: Math.random().toString(36).substring(2, 9),
        text: newText,
        font: selectedFont,
        color: textColor,
        x: textX,
        y: textY,
        size: textSize
      });
    });
    setNewText("");
  };

  if (!currentItem) return null;

  const { filter, adjustments } = currentItem.editState;
  let cssFilter = filter !== "none" ? filter : "";
  
  if (adjustments.brightness && adjustments.brightness !== 100) cssFilter += ` brightness(${adjustments.brightness}%)`;
  if (adjustments.contrast && adjustments.contrast !== 100) cssFilter += ` contrast(${adjustments.contrast}%)`;
  if (adjustments.saturation && adjustments.saturation !== 100) cssFilter += ` saturate(${adjustments.saturation}%)`;
  if (adjustments.warmth && adjustments.warmth !== 100) cssFilter += ` sepia(${Math.abs(adjustments.warmth - 100) / 2}%)`; 
  if (adjustments.fade && adjustments.fade > 0) cssFilter += ` opacity(${100 - adjustments.fade / 2}%)`; 
  
  cssFilter = cssFilter.trim() || "none";

  return (
    <div className="flex flex-col h-full bg-black w-full overflow-hidden">
      <div className="flex items-center justify-between p-4 border-b border-white/10 shrink-0">
        <Button variant="ghost" onClick={() => setStep("SELECT_MEDIA")}>
          <X className="w-5 h-5 mr-2" /> Cancel
        </Button>
        <div className="font-semibold text-white">Edit Media</div>
        <Button onClick={() => setStep("DETAILS")}>
          Next <ChevronRight className="w-5 h-5 ml-2" />
        </Button>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center p-4 bg-zinc-950 overflow-hidden relative">
        <div className="relative flex max-w-full max-h-full items-center justify-center bg-black/50 shadow-2xl overflow-hidden rounded-lg transition-all duration-300">
          {currentItem.type === "VIDEO" ? (
            <video 
              src={currentItem.originalUrl} 
              controls 
              className="max-w-full max-h-full object-contain" 
              style={{ filter: cssFilter }} 
            />
          ) : (
            <img 
              src={currentItem.originalUrl} 
              className="max-w-full max-h-full object-contain pointer-events-none" 
              style={{ filter: cssFilter }} 
              alt="Preview"
            />
          )}
          {currentItem.type === "IMAGE" && (
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
              {(currentItem.editState.textElements || []).map((t: any, idx: number) => (
                <div 
                  key={t.id} 
                  className="absolute whitespace-nowrap -translate-x-1/2 -translate-y-1/2 font-bold text-center"
                  style={{ 
                    left: `${t.x}%`, 
                    top: `${t.y}%`, 
                    color: t.color, 
                    fontFamily: t.font, 
                    fontSize: `${t.size}vh`,
                    textShadow: '0 2px 4px rgba(0,0,0,0.8)'
                  }}
                >
                  {t.text}
                </div>
              ))}
            </div>
          )}
        </div>
        
        {mediaItems.length > 1 && (
          <div className="absolute top-1/2 left-0 right-0 -translate-y-1/2 flex justify-between px-4 pointer-events-none">
            <Button 
              variant="secondary" 
              size="icon" 
              className="rounded-full pointer-events-auto opacity-70 hover:opacity-100"
              disabled={currentMediaIndex === 0}
              onClick={() => setCurrentMediaIndex?.(Math.max(0, currentMediaIndex - 1))}
            >
              <ChevronLeft className="w-6 h-6" />
            </Button>
            <Button 
              variant="secondary" 
              size="icon" 
              className="rounded-full pointer-events-auto opacity-70 hover:opacity-100"
              disabled={currentMediaIndex === mediaItems.length - 1}
              onClick={() => setCurrentMediaIndex?.(Math.min(mediaItems.length - 1, currentMediaIndex + 1))}
            >
              <ChevronRightIcon className="w-6 h-6" />
            </Button>
          </div>
        )}
      </div>

      <div className="shrink-0 bg-zinc-900 border-t border-white/10 flex flex-col transition-all duration-300">
        <div className="flex border-b border-white/10">
          <button className={`flex-1 p-3 flex items-center justify-center gap-2 ${activeTab === "FILTERS" ? "text-blue-500 border-b-2 border-blue-500 bg-zinc-800/50" : "text-zinc-400 hover:bg-zinc-800/30"}`} onClick={() => { setActiveTab(activeTab === "FILTERS" ? null : "FILTERS"); setIsManagingFilters(false); }}>
            <Palette className="w-4 h-4" /> <span className="text-sm font-medium">Filters</span>
          </button>
          <button className={`flex-1 p-3 flex items-center justify-center gap-2 ${activeTab === "ADJUST" ? "text-blue-500 border-b-2 border-blue-500 bg-zinc-800/50" : "text-zinc-400 hover:bg-zinc-800/30"}`} onClick={() => setActiveTab(activeTab === "ADJUST" ? null : "ADJUST")}>
            <SlidersHorizontal className="w-4 h-4" /> <span className="text-sm font-medium">Adjust</span>
          </button>
          <button className={`flex-1 p-3 flex items-center justify-center gap-2 ${activeTab === "TEXT" ? "text-blue-500 border-b-2 border-blue-500 bg-zinc-800/50" : "text-zinc-400 hover:bg-zinc-800/30"}`} onClick={() => setActiveTab(activeTab === "TEXT" ? null : "TEXT")}>
            <Type className="w-4 h-4" /> <span className="text-sm font-medium">Text</span>
          </button>
        </div>

        {activeTab && (
          <div className="h-[230px] sm:h-[250px] overflow-y-auto p-4 custom-scrollbar">
            {activeTab === "FILTERS" && (
              isManagingFilters ? (
                <div className="flex flex-col h-full max-w-xl mx-auto">
                  <div className="flex justify-between items-center mb-4 px-2 border-b border-white/10 pb-2 shrink-0">
                    <h3 className="font-semibold text-white text-sm">Manage Filters</h3>
                    <Button size="sm" variant="ghost" onClick={() => setIsManagingFilters(false)}>Done</Button>
                  </div>
                  <div className="flex-1 overflow-y-auto px-2 space-y-2 custom-scrollbar">
                    {FILTERS.map(f => (
                      <div key={f.name} className="flex justify-between items-center py-2 border-b border-white/5">
                        <span className="text-sm text-zinc-300">{f.name}</span>
                        {f.name === "Normal" ? (
                          <span className="text-xs text-zinc-500 mr-1">Required</span>
                        ) : (
                          <button onClick={() => toggleFilter(f.name)} className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${enabledFilters.includes(f.name) ? 'bg-blue-500' : 'bg-zinc-800 border border-zinc-700'}`}>
                            {enabledFilters.includes(f.name) && <Check className="w-4 h-4 text-white" />}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex gap-4 overflow-x-auto pb-4 snap-x items-center custom-scrollbar h-full">
                  {FILTERS.filter(f => enabledFilters.includes(f.name)).map(f => (
                    <button 
                      key={f.name}
                      className={`flex-shrink-0 flex flex-col items-center gap-2 snap-center rounded-xl p-2 transition-all ${currentItem.editState.filter === f.filter ? "bg-blue-500/20 scale-105" : "hover:bg-zinc-800"}`}
                      onClick={() => updateEditState((d: any) => { d.filter = f.filter; })}
                    >
                      <div className="w-20 h-20 rounded-lg bg-zinc-800 overflow-hidden relative border border-white/10 shadow-inner">
                        {currentItem.type === "IMAGE" ? (
                          <img src={currentItem.originalUrl} className="w-full h-full object-cover" style={{ filter: f.filter }} alt={f.name} />
                        ) : (
                          <video src={currentItem.originalUrl} className="w-full h-full object-cover" style={{ filter: f.filter }} />
                        )}
                      </div>
                      <span className={`text-xs font-medium ${currentItem.editState.filter === f.filter ? "text-blue-400" : "text-zinc-400"}`}>{f.name}</span>
                    </button>
                  ))}
                  <div className="px-4 flex-shrink-0 flex items-center justify-center h-full">
                    <button 
                      onClick={() => setIsManagingFilters(true)}
                      className="flex flex-col items-center justify-center gap-2 w-20 h-20 rounded-lg bg-zinc-800 border border-zinc-700 hover:bg-zinc-700 transition-colors"
                    >
                      <Settings2 className="w-6 h-6 text-zinc-400" />
                      <span className="text-[10px] text-zinc-400 font-medium">Manage</span>
                    </button>
                  </div>
                </div>
              )
            )}
            
            {activeTab === "ADJUST" && (
              <div className="max-w-2xl mx-auto space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-6">
                  <div className="space-y-3">
                    <div className="flex justify-between text-sm"><label className="text-zinc-400 font-medium">Brightness</label><span className="text-zinc-500">{currentItem.editState.adjustments.brightness || 100}%</span></div>
                    <Slider value={[currentItem.editState.adjustments.brightness || 100]} min={0} max={200} step={1} onValueChange={(val: number[]) => updateEditState((d: any) => { d.adjustments.brightness = val[0]; })} />
                  </div>
                  <div className="space-y-3">
                    <div className="flex justify-between text-sm"><label className="text-zinc-400 font-medium">Contrast</label><span className="text-zinc-500">{currentItem.editState.adjustments.contrast || 100}%</span></div>
                    <Slider value={[currentItem.editState.adjustments.contrast || 100]} min={0} max={200} step={1} onValueChange={(val: number[]) => updateEditState((d: any) => { d.adjustments.contrast = val[0]; })} />
                  </div>
                  <div className="space-y-3">
                    <div className="flex justify-between text-sm"><label className="text-zinc-400 font-medium">Saturation</label><span className="text-zinc-500">{currentItem.editState.adjustments.saturation || 100}%</span></div>
                    <Slider value={[currentItem.editState.adjustments.saturation || 100]} min={0} max={200} step={1} onValueChange={(val: number[]) => updateEditState((d: any) => { d.adjustments.saturation = val[0]; })} />
                  </div>
                  <div className="space-y-3">
                    <div className="flex justify-between text-sm"><label className="text-zinc-400 font-medium">Warmth</label><span className="text-zinc-500">{currentItem.editState.adjustments.warmth || 100}%</span></div>
                    <Slider value={[currentItem.editState.adjustments.warmth || 100]} min={0} max={200} step={1} onValueChange={(val: number[]) => updateEditState((d: any) => { d.adjustments.warmth = val[0]; })} />
                  </div>
                  <div className="space-y-3">
                    <div className="flex justify-between text-sm"><label className="text-zinc-400 font-medium">Fade</label><span className="text-zinc-500">{currentItem.editState.adjustments.fade || 0}%</span></div>
                    <Slider value={[currentItem.editState.adjustments.fade || 0]} min={0} max={100} step={1} onValueChange={(val: number[]) => updateEditState((d: any) => { d.adjustments.fade = val[0]; })} />
                  </div>
                </div>
                <div className="flex justify-end pt-2 border-t border-white/5">
                  <Button variant="outline" size="sm" onClick={() => updateEditState((d: any) => { d.adjustments = { brightness: 100, contrast: 100, saturation: 100, warmth: 100, fade: 0, vignette: 0 }; })}>
                    Reset All
                  </Button>
                </div>
              </div>
            )}

            {activeTab === "TEXT" && (
               <div className="flex flex-col md:flex-row gap-6 max-w-4xl mx-auto">
                 <div className="flex-1 space-y-4">
                   <Input 
                     placeholder="Enter text to overlay..." 
                     value={newText}
                     onChange={e => setNewText(e.target.value)}
                     className="bg-zinc-800 border-zinc-700 text-lg py-6"
                   />
                   <div className="flex flex-wrap gap-2">
                     {FONTS.map(font => (
                       <button
                         key={font}
                         onClick={() => setSelectedFont(font)}
                         className={`text-sm py-1.5 px-3 rounded-full border transition-all ${selectedFont === font ? "border-blue-500 bg-blue-500/20 text-blue-200" : "border-zinc-700 hover:border-zinc-500 text-zinc-300"}`}
                         style={{ fontFamily: font }}
                       >
                         {font}
                       </button>
                     ))}
                   </div>
                 </div>
                 
                 <div className="w-full md:w-64 space-y-4 bg-zinc-800/30 p-4 rounded-xl border border-white/5">
                   <div className="space-y-1">
                     <label className="text-xs text-zinc-400 font-medium">Color</label>
                     <div className="flex gap-2 items-center">
                       <input type="color" value={textColor} onChange={e => setTextColor(e.target.value)} className="w-8 h-8 rounded cursor-pointer bg-transparent border-0 p-0" />
                       <span className="text-sm font-mono text-zinc-400 uppercase">{textColor}</span>
                     </div>
                   </div>
                   
                   <div className="space-y-1">
                     <div className="flex justify-between"><label className="text-xs text-zinc-400 font-medium">Size</label></div>
                     <Slider value={[textSize]} min={2} max={30} onValueChange={(val: number[]) => setTextSize(val[0])} />
                   </div>
                   
                   <div className="space-y-1">
                     <div className="flex justify-between"><label className="text-xs text-zinc-400 font-medium">Position X</label></div>
                     <Slider value={[textX]} min={0} max={100} onValueChange={(val: number[]) => setTextX(val[0])} />
                   </div>
                   
                   <div className="space-y-1">
                     <div className="flex justify-between"><label className="text-xs text-zinc-400 font-medium">Position Y</label></div>
                     <Slider value={[textY]} min={0} max={100} onValueChange={(val: number[]) => setTextY(val[0])} />
                   </div>
                   
                   <Button className="w-full mt-2" onClick={handleAddText} disabled={!newText.trim()}>Add Text</Button>
                 </div>

                 {currentItem.editState.textElements?.length > 0 && (
                   <div className="w-full md:w-64 flex flex-col gap-2 max-h-[200px] overflow-y-auto custom-scrollbar p-2">
                     <h4 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1">Active Elements</h4>
                     {currentItem.editState.textElements.map((t: any, idx: number) => (
                       <div key={t.id} className="flex items-center justify-between bg-zinc-800/80 p-2.5 rounded-lg border border-white/5 group">
                         <span className="text-sm truncate max-w-[120px] font-medium" style={{ fontFamily: t.font, color: t.color }}>{t.text}</span>
                         <button onClick={() => updateEditState((d: any) => d.textElements.splice(idx, 1))} className="text-red-400/50 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity p-1">
                           <Trash2 className="w-4 h-4" />
                         </button>
                       </div>
                     ))}
                   </div>
                 )}
               </div>
            )}
          </div>
        )}
      </div>
      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar { width: 6px; height: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #3f3f46; border-radius: 4px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #52525b; }
      `}} />
    </div>
  );
}
