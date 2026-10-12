import React, { useState, useEffect, useRef } from "react";
import { Search, Play, Pause, Loader2, Music2, X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogHeader } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export interface AudioTrack {
  id: string;
  title: string;
  artist: string;
  album?: string;
  coverUrl?: string;
  audioUrl: string;
  duration: number;
  category?: string;
  genre?: string;
  language?: string;
  isFeatured: boolean;
}

interface AudioPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (track: AudioTrack) => void;
}

const CATEGORIES = [
  "Trending", "Popular", "New", "Chill", "Happy", "Romantic", "Travel", 
  "Party", "Lo-fi", "Instrumental", "Cinematic", "Devotional", "Motivational", 
  "Gaming", "Ambient"
];

const LANGUAGES = [
  "All Languages", "Hindi", "English", "Gujarati", "Marathi", "Punjabi", 
  "Tamil", "Telugu", "Bengali", "Kannada", "Malayalam", "Odia", 
  "Assamese", "Urdu", "Other"
];

export function AudioPickerModal({ isOpen, onClose, onSelect }: AudioPickerModalProps) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [language, setLanguage] = useState("All Languages");
  const [tracks, setTracks] = useState<AudioTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (isOpen) {
      fetchTracks();
    } else {
      stopPreview();
      setCategory("");
      setLanguage("All Languages");
      setSearch("");
    }
  }, [isOpen, category, language]);

  // Debounced search effect
  useEffect(() => {
    if (!isOpen) return;
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(() => {
      fetchTracks();
    }, 500);
    return () => {
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    };
  }, [search]);

  const fetchTracks = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: "1",
        limit: "30"
      });
      if (search) params.append("search", search);
      if (category) params.append("category", category);
      if (language && language !== "All Languages") params.append("language", language);

      const res = await fetch(`/api/audio?` + params.toString());
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          setTracks(json.data.tracks);
        }
      }
    } catch (e) {
      console.error("Failed to fetch tracks", e);
    } finally {
      setLoading(false);
    }
  };

  const stopPreview = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlayingId(null);
  };

  const togglePreview = (track: AudioTrack) => {
    if (playingId === track.id) {
      stopPreview();
    } else {
      stopPreview();
      setPlayingId(track.id);
      if (!audioRef.current) {
        audioRef.current = new Audio(track.audioUrl);
      } else {
        audioRef.current.src = track.audioUrl;
      }
      audioRef.current.play().catch(e => console.error("Playback error", e));
      
      audioRef.current.onended = () => {
        setPlayingId(null);
      };
    }
  };

  const formatDuration = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return m + ":" + (s < 10 ? "0" : "") + s;
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[450px] p-0 bg-zinc-950 border-white/10 text-white flex flex-col h-[85vh] sm:h-[600px] overflow-hidden">
        <DialogHeader className="p-4 pb-2 shrink-0 border-b border-white/10">
          <div className="flex justify-between items-center mb-2">
            <DialogTitle className="text-xl">Add Music</DialogTitle>
            <DialogDescription className="sr-only">Search and select background music for your story</DialogDescription>
          </div>
          
          <div className="relative mb-3">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/50" />
            <input 
              type="text"
              placeholder="Search music..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-white/10 border-transparent focus:border-white/20 focus:ring-0 rounded-full py-2 pl-10 pr-4 text-sm text-white placeholder:text-white/50 outline-none"
            />
          </div>

          <div className="flex gap-2 mb-2">
            <select 
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="bg-white/10 border-transparent text-white text-xs rounded-full px-3 py-1.5 focus:ring-0 outline-none cursor-pointer"
            >
              {LANGUAGES.map(lang => (
                <option key={lang} value={lang} className="bg-zinc-900">{lang}</option>
              ))}
            </select>
          </div>

          <div className="flex overflow-x-auto no-scrollbar gap-2 pb-2 -mx-4 px-4">
            <button 
              onClick={() => setCategory("")}
              className={`whitespace-nowrap px-4 py-1.5 rounded-full text-xs font-medium transition-colors ${!category ? 'bg-white text-black' : 'bg-white/10 text-white hover:bg-white/20'}`}
            >
              All
            </button>
            {CATEGORIES.map(c => (
              <button 
                key={c}
                onClick={() => setCategory(c)}
                className={`whitespace-nowrap px-4 py-1.5 rounded-full text-xs font-medium transition-colors ${category === c ? 'bg-white text-black' : 'bg-white/10 text-white hover:bg-white/20'}`}
              >
                {c}
              </button>
            ))}
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-2">
          {loading ? (
            <div className="flex flex-col items-center justify-center h-full text-white/50">
              <Loader2 className="h-8 w-8 animate-spin mb-2" />
              <p className="text-sm">Loading library...</p>
            </div>
          ) : tracks.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-white/50 p-6 text-center">
              <Music2 className="h-12 w-12 mb-4 opacity-50" />
              <p className="text-base font-medium text-white/80 mb-1">Music library is ready</p>
              <p className="text-sm">No licensed tracks have been added yet.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              {tracks.map((track) => (
                <div key={track.id} className="flex items-center gap-3 p-2 rounded-xl hover:bg-white/5 transition-colors group">
                  <div 
                    className="h-12 w-12 bg-white/10 rounded-lg flex items-center justify-center shrink-0 cursor-pointer relative overflow-hidden"
                    onClick={() => togglePreview(track)}
                  >
                    {track.coverUrl ? (
                      <img src={track.coverUrl} alt={track.title} className="absolute inset-0 w-full h-full object-cover" />
                    ) : (
                      <Music2 className="h-5 w-5 text-white/50" />
                    )}
                    <div className={`absolute inset-0 flex items-center justify-center bg-black/40 transition-opacity ${playingId === track.id ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
                      {playingId === track.id ? (
                        <Pause className="h-5 w-5 text-white drop-shadow-md" fill="currentColor" />
                      ) : (
                        <Play className="h-5 w-5 text-white drop-shadow-md ml-0.5" fill="currentColor" />
                      )}
                    </div>
                  </div>
                  
                  <div className="flex-1 min-w-0 cursor-pointer" onClick={() => onSelect(track)}>
                    <p className="font-medium text-sm truncate text-white">{track.title}</p>
                    <p className="text-xs text-white/60 truncate">
                      {track.artist}
                      {track.language && track.language !== "Other" && (
                        <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-white/10 text-white/70">
                          {track.language}
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs text-white/40">{formatDuration(track.duration)}</span>
                    <Button 
                      size="sm" 
                      variant="secondary" 
                      className="h-8 px-3 rounded-full text-xs"
                      onClick={() => onSelect(track)}
                    >
                      Add
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}