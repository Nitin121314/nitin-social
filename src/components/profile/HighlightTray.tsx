"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Plus, Loader2, Check, Settings, Trash2, Edit2, ChevronLeft, ChevronRight, GripVertical } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { StoryViewer } from "@/components/feed/StoryViewer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

interface HighlightItem {
  id: string;
  order: number;
  story?: { id: string; mediaUrl: string; type: string; createdAt: string | Date };
  post?: { id: string; media: { url: string; type: string }[]; createdAt: string | Date };
  reel?: { id: string; videoUrl: string; thumbnailUrl: string | null; createdAt: string | Date };
}

interface Highlight {
  id: string;
  title: string;
  coverUrl: string | null;
  stories: HighlightItem[];
}

interface FetchedStory {
  id: string;
  mediaUrl: string;
  type: string;
  createdAt: string;
}
interface FetchedPost {
  id: string;
  media: { url: string; type: string }[];
  createdAt: string;
}
interface FetchedReel {
  id: string;
  videoUrl: string;
  thumbnailUrl: string | null;
  createdAt: string;
}

interface ContentData {
  stories: FetchedStory[];
  posts: FetchedPost[];
  reels: FetchedReel[];
}

interface HighlightTrayProps {
  highlights: Highlight[];
  isOwnProfile: boolean;
  user: {
    id: string;
    username: string;
    image: string | null;
  };
}

type TabType = "STORY" | "POST" | "REEL";

export function HighlightTray({ highlights: initialHighlights, isOwnProfile, user }: HighlightTrayProps) {
  const [selectedHighlightIndex, setSelectedHighlightIndex] = useState<number | null>(null);
  
  // Modal states
  const [isCreating, setIsCreating] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editingHighlightId, setEditingHighlightId] = useState<string | null>(null);
  const router = useRouter();

  // Form states
  const [title, setTitle] = useState("New Highlight");
  const [selectedItems, setSelectedItems] = useState<{ type: TabType; id: string }[]>([]);
  const [coverUrl, setCoverUrl] = useState<string>("");
  const [activeTab, setActiveTab] = useState<TabType>("STORY");
  
  const [contentData, setContentData] = useState<ContentData>({ stories: [], posts: [], reels: [] });
  const [loadingContent, setLoadingContent] = useState(false);
  const [saving, setSaving] = useState(false);

  const fetchContent = async () => {
    setLoadingContent(true);
    try {
      const res = await fetch("/api/profile/highlight-content");
      const data = await res.json();
      if (data.success) {
        setContentData(data.data);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setLoadingContent(false);
    }
  };

  const openCreateModal = async () => {
    setIsCreating(true);
    setTitle("New Highlight");
    setSelectedItems([]);
    setCoverUrl("");
    setActiveTab("STORY");
    await fetchContent();
  };

  const openEditModal = async (highlight: Highlight) => {
    setIsEditing(true);
    setEditingHighlightId(highlight.id);
    setTitle(highlight.title);
    setCoverUrl(highlight.coverUrl || "");
    
    const items = highlight.stories.map(item => {
      if (item.story) return { type: "STORY" as TabType, id: item.story.id };
      if (item.post) return { type: "POST" as TabType, id: item.post.id };
      if (item.reel) return { type: "REEL" as TabType, id: item.reel.id };
      return { type: "STORY" as TabType, id: "" };
    }).filter(i => i.id !== "");
    
    setSelectedItems(items);
    setActiveTab("STORY");
    await fetchContent();
  };

  const toggleSelection = (type: TabType, id: string) => {
    setSelectedItems(prev => {
      const exists = prev.some(item => item.type === type && item.id === id);
      if (exists) {
        return prev.filter(item => !(item.type === type && item.id === id));
      } else {
        return [...prev, { type, id }];
      }
    });
  };

  const handleSave = async () => {
    if (selectedItems.length === 0 || !title.trim()) return;
    setSaving(true);
    try {
      const payload = { title, coverUrl: coverUrl || undefined, items: selectedItems };
      let res;
      if (isEditing && editingHighlightId) {
        res = await fetch(`/api/highlights/${editingHighlightId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
      } else {
        res = await fetch("/api/highlights", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
      }
      
      const data = await res.json();
      if (data.success) {
        setIsCreating(false);
        setIsEditing(false);
        router.refresh();
      } else {
        alert(data.error || "Failed to save highlight");
      }
    } catch (e) {
      console.error(e);
      alert("Error saving highlight");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this highlight?")) return;
    try {
      const res = await fetch(`/api/highlights/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) {
        router.refresh();
      }
    } catch(e) {
      console.error(e);
    }
  };

  const getMediaPreview = (type: TabType, id: string) => {
    if (type === "STORY") return contentData.stories.find(s => s.id === id)?.mediaUrl;
    if (type === "POST") return contentData.posts.find(p => p.id === id)?.media[0]?.url;
    if (type === "REEL") {
      const reel = contentData.reels.find(r => r.id === id);
      return reel?.thumbnailUrl || reel?.videoUrl;
    }
    return undefined;
  };

  const currentHighlight = selectedHighlightIndex !== null ? initialHighlights[selectedHighlightIndex] : null;

  return (
    <div className="w-full flex gap-4 overflow-x-auto py-2 no-scrollbar mb-6">
      
      {isOwnProfile && (
        <div className="flex flex-col items-center gap-2 cursor-pointer min-w-[72px] group" onClick={openCreateModal}>
          <div className="p-[2px] rounded-full bg-white/10 relative z-10 border border-white/20 group-hover:bg-white/20 transition-colors flex items-center justify-center w-[64px] h-[64px]">
            <Plus className="w-8 h-8 text-white/50 group-hover:text-white/90 transition-colors" />
          </div>
          <span className="text-xs text-white/80 font-medium group-hover:text-white transition-colors">New</span>
        </div>
      )}

      {initialHighlights.map((highlight, index) => {
        let defaultCover = "";
        const firstItem = highlight.stories[0];
        if (firstItem) {
          if (firstItem.story) defaultCover = firstItem.story.mediaUrl;
          else if (firstItem.post) defaultCover = firstItem.post.media[0]?.url || "";
          else if (firstItem.reel) defaultCover = firstItem.reel.thumbnailUrl || firstItem.reel.videoUrl || "";
        }

        return (
          <div key={highlight.id} className="flex flex-col items-center gap-2 cursor-pointer min-w-[72px] group relative">
            <div className="p-[2px] rounded-full bg-white/20 relative z-10" onClick={() => setSelectedHighlightIndex(index)}>
              <Avatar className="h-[60px] w-[60px] border-[3px] border-zinc-950 object-cover bg-zinc-900">
                <AvatarImage src={highlight.coverUrl || defaultCover} className="object-cover" />
                <AvatarFallback className="bg-zinc-900 text-white">{highlight.title[0]}</AvatarFallback>
              </Avatar>
            </div>
            <span className="text-xs text-white/80 max-w-[70px] truncate text-center font-medium group-hover:text-white transition-colors">
              {highlight.title}
            </span>

            {isOwnProfile && (
              <DropdownMenu>
                <DropdownMenuTrigger className="absolute -top-1 -right-2 h-6 w-6 rounded-full bg-black/60 border border-white/10 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer hover:bg-black/80">
                  <Settings className="h-3 w-3 text-white" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="bg-zinc-900 border-white/10 text-white">
                  <DropdownMenuItem onClick={() => openEditModal(highlight)} className="cursor-pointer hover:bg-white/10">
                    <Edit2 className="w-4 h-4 mr-2" /> Edit Highlight
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleDelete(highlight.id)} className="cursor-pointer text-red-400 hover:bg-red-500/20">
                    <Trash2 className="w-4 h-4 mr-2" /> Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        );
      })}

      {/* Viewer Modal */}
      <Dialog open={selectedHighlightIndex !== null} onOpenChange={(open) => { if (!open) setSelectedHighlightIndex(null); }}>
        <DialogContent showCloseButton={false} className="sm:max-w-[400px] h-[85vh] p-0 bg-black border-white/10 flex items-center justify-center backdrop-blur-xl shadow-3d overflow-hidden rounded-2xl [&>button]:hidden">
          {currentHighlight && currentHighlight.stories.length > 0 && (
            <StoryViewer 
              userStories={[{
                user,
                hasUnseen: false,
                stories: currentHighlight.stories
                  // Skip slots where the linked Story was deleted (storyId → NULL via SetNull)
                  // and neither a post nor reel fills the slot.
                  .filter(s => s.story !== null || s.post !== null || s.reel !== null)
                  .map(s => {
                    let mediaUrl = "";
                    let type = "IMAGE";
                    let createdAt = new Date().toISOString();
                    
                    if (s.story) {
                      mediaUrl = s.story.mediaUrl;
                      type = s.story.type;
                      createdAt = typeof s.story.createdAt === 'string' ? s.story.createdAt : s.story.createdAt.toISOString();
                    } else if (s.post) {
                      mediaUrl = s.post.media[0]?.url || "";
                      type = s.post.media[0]?.type || "IMAGE";
                      createdAt = typeof s.post.createdAt === 'string' ? s.post.createdAt : s.post.createdAt.toISOString();
                    } else if (s.reel) {
                      mediaUrl = s.reel.videoUrl;
                      type = "VIDEO";
                      createdAt = typeof s.reel.createdAt === 'string' ? s.reel.createdAt : s.reel.createdAt.toISOString();
                    }
                  
                    return {
                      id: s.id,
                      mediaUrl,
                      type,
                      createdAt,
                      expiresAt: "2099-12-31T23:59:59.000Z",
                      isSeen: true
                    };
                  })
              }]}
              initialUserIndex={0} 
              currentUserId={user.id} 
              onClose={() => setSelectedHighlightIndex(null)}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Create / Edit Modal */}
      <Dialog open={isCreating || isEditing} onOpenChange={(open) => { 
        if(!open) { setIsCreating(false); setIsEditing(false); } 
      }}>
        <DialogContent aria-describedby="highlight-description" className="bg-zinc-950 border-white/10 text-white max-w-[500px] rounded-2xl p-0 overflow-hidden flex flex-col max-h-[85vh]">
          <DialogHeader className="p-4 border-b border-white/10 bg-white/5 flex flex-row items-center justify-between">
            <DialogTitle className="text-xl font-bold">{isEditing ? "Edit Highlight" : "New Highlight"}</DialogTitle>
          </DialogHeader>
          <div id="highlight-description" className="sr-only">Create or edit a highlight collection</div>
          
          <div className="p-4 overflow-y-auto custom-scrollbar flex-1">
            <div className="space-y-6">
              
              <div className="flex flex-col items-center gap-2 mb-2">
                <div className="w-20 h-20 rounded-full overflow-hidden bg-zinc-900 border-[3px] border-zinc-950 shadow-md shrink-0 relative group">
                  {coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={coverUrl} alt="Cover" className="w-full h-full object-cover" />
                  ) : selectedItems.length > 0 ? (
                     // eslint-disable-next-line @next/next/no-img-element
                    <img src={getMediaPreview(selectedItems[0].type, selectedItems[0].id) || ""} alt="Cover" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-zinc-800" />
                  )}
                  <label className="absolute inset-0 bg-black/50 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer">
                    <span className="text-[10px] font-semibold text-white">CHANGE</span>
                    <input type="file" className="hidden" accept="image/*" onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const formData = new FormData();
                      formData.append("file", file);
                      try {
                        const res = await fetch("/api/upload", { method: "POST", body: formData });
                        const data = await res.json();
                        if (data.success) {
                          setCoverUrl(data.url);
                        }
                      } catch (error) {
                        console.error("Cover upload failed", error);
                      }
                    }} aria-label="Change Highlight Cover" />
                  </label>
                </div>
                <div className="flex items-center justify-center">
                  <label className="text-xs font-semibold text-blue-400 cursor-pointer hover:text-blue-300">
                    Change Cover
                    <input type="file" className="hidden" accept="image/*" onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const formData = new FormData();
                      formData.append("file", file);
                      try {
                        const res = await fetch("/api/upload", { method: "POST", body: formData });
                        const data = await res.json();
                        if (data.success) {
                          setCoverUrl(data.url);
                        }
                      } catch (error) {
                        console.error("Cover upload failed", error);
                      }
                    }} aria-label="Change Highlight Cover" />
                  </label>
                </div>
              </div>

              <div>
                <label className="text-sm text-white/60 mb-1 block">Highlight Name</label>
                <Input 
                  value={title} 
                  onChange={(e) => setTitle(e.target.value)} 
                  className="bg-white/5 border-white/10 text-white focus-visible:ring-1 focus-visible:ring-white/20"
                  maxLength={30}
                  placeholder="Enter highlight name..."
                />
              </div>

              <div>
                <label className="text-sm text-white/60 mb-3 block">Select Content</label>
                
                <div className="flex gap-2 mb-4 border-b border-white/10 pb-2">
                  <button onClick={() => setActiveTab("STORY")} className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${activeTab === "STORY" ? "bg-white text-black" : "text-white/60 hover:bg-white/10"}`}>Stories</button>
                  <button onClick={() => setActiveTab("POST")} className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${activeTab === "POST" ? "bg-white text-black" : "text-white/60 hover:bg-white/10"}`}>Posts</button>
                  <button onClick={() => setActiveTab("REEL")} className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${activeTab === "REEL" ? "bg-white text-black" : "text-white/60 hover:bg-white/10"}`}>Reels</button>
                </div>

                {loadingContent ? (
                  <div className="flex justify-center p-8"><Loader2 className="w-6 h-6 animate-spin text-white/50" /></div>
                ) : (
                  <div className="grid grid-cols-3 gap-2 h-[280px] overflow-y-auto no-scrollbar p-1 content-start">
                    
                    {activeTab === "STORY" && contentData.stories.length === 0 && (
                      <div className="col-span-3 text-center p-8 text-white/50 text-sm bg-white/5 rounded-xl border border-white/5">No stories available yet.</div>
                    )}
                    {activeTab === "POST" && contentData.posts.length === 0 && (
                      <div className="col-span-3 text-center p-8 text-white/50 text-sm bg-white/5 rounded-xl border border-white/5">No posts available yet.</div>
                    )}
                    {activeTab === "REEL" && contentData.reels.length === 0 && (
                      <div className="col-span-3 text-center p-8 text-white/50 text-sm bg-white/5 rounded-xl border border-white/5">No reels available yet.</div>
                    )}

                    {activeTab === "STORY" && contentData.stories.map(item => {
                      const isSelected = selectedItems.some(i => i.type === "STORY" && i.id === item.id);
                      return (
                        <div key={item.id} className={`relative aspect-[9/16] bg-zinc-900 rounded-md overflow-hidden cursor-pointer border-2 transition-colors ${isSelected ? 'border-blue-500' : 'border-transparent'}`} onClick={() => toggleSelection("STORY", item.id)}>
                          {item.type === "IMAGE" ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={item.mediaUrl} className="w-full h-full object-cover" alt="story" />
                          ) : (
                            <video src={item.mediaUrl} className="w-full h-full object-cover" />
                          )}
                          {isSelected && <div className="absolute top-1 right-1 bg-blue-500 rounded-full p-0.5 z-10"><Check className="w-3 h-3 text-white" /></div>}
                        </div>
                      );
                    })}

                    {activeTab === "POST" && contentData.posts.map(item => {
                      const isSelected = selectedItems.some(i => i.type === "POST" && i.id === item.id);
                      return (
                        <div key={item.id} className={`relative aspect-square bg-zinc-900 rounded-md overflow-hidden cursor-pointer border-2 transition-colors ${isSelected ? 'border-blue-500' : 'border-transparent'}`} onClick={() => toggleSelection("POST", item.id)}>
                          {item.media[0]?.type === "IMAGE" ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={item.media[0]?.url} className="w-full h-full object-cover" alt="post" />
                          ) : (
                            <video src={item.media[0]?.url} className="w-full h-full object-cover" />
                          )}
                          {isSelected && <div className="absolute top-1 right-1 bg-blue-500 rounded-full p-0.5 z-10"><Check className="w-3 h-3 text-white" /></div>}
                        </div>
                      );
                    })}

                    {activeTab === "REEL" && contentData.reels.map(item => {
                      const isSelected = selectedItems.some(i => i.type === "REEL" && i.id === item.id);
                      return (
                        <div key={item.id} className={`relative aspect-[9/16] bg-zinc-900 rounded-md overflow-hidden cursor-pointer border-2 transition-colors ${isSelected ? 'border-blue-500' : 'border-transparent'}`} onClick={() => toggleSelection("REEL", item.id)}>
                          {item.thumbnailUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={item.thumbnailUrl} className="w-full h-full object-cover" alt="reel" />
                          ) : (
                            <video src={item.videoUrl} className="w-full h-full object-cover" />
                          )}
                          {isSelected && <div className="absolute top-1 right-1 bg-blue-500 rounded-full p-0.5 z-10"><Check className="w-3 h-3 text-white" /></div>}
                        </div>
                      );
                    })}

                  </div>
                )}
              </div>
            </div>
          </div>

          <DialogFooter className="p-4 border-t border-white/10 bg-white/5 flex gap-2 sm:justify-end">
            <Button variant="ghost" onClick={() => { setIsCreating(false); setIsEditing(false); }} className="text-white/70 hover:text-white hover:bg-white/10">
              Cancel
            </Button>
            <Button 
              className="bg-white text-black hover:bg-white/90 font-semibold" 
              onClick={handleSave}
              disabled={selectedItems.length === 0 || !title.trim() || saving}
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              {isEditing ? 'Save Changes' : 'Create Highlight'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
