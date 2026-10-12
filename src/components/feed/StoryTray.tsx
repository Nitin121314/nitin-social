"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Plus } from "lucide-react";
import { useState, useRef } from "react";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { StoryViewer } from "@/components/feed/StoryViewer";
import { StoryEditor } from "@/components/story/StoryEditor";
import { useSession } from "next-auth/react";

interface Story {
  id: string;
  mediaUrl: string;
  type: string;
  createdAt: string;
  isLiked?: boolean;
}

interface UserStories {
  user: {
    id: string;
    username: string;
    image: string | null;
  };
  stories: Story[];
  hasUnseen?: boolean;
}

interface StoryTrayProps {
  userStories: UserStories[];
  currentUserId: string;
}

export function StoryTray({ userStories, currentUserId }: StoryTrayProps) {
  const { data: session } = useSession();
  const [selectedUserStoryIndex, setSelectedUserStoryIndex] = useState<number | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);

  const currentUserHasStory = userStories.some(us => us.user.id === currentUserId);

  return (
    <div className="w-full flex gap-4 overflow-x-auto py-4 px-2 no-scrollbar mb-8">
      
      {/* Create Story Button */}
      {!currentUserHasStory && (
        <div 
          className="flex flex-col items-center gap-2 cursor-pointer min-w-[72px] group"
          onClick={() => setIsEditorOpen(true)}
        >
          <div className="relative">
            <div className="absolute inset-0 bg-white/5 rounded-full blur-sm group-hover:bg-white/10 transition-colors"></div>
            <Avatar className="h-16 w-16 border-2 border-dashed border-white/20 relative z-10 group-hover:border-white/40 transition-colors">
              <AvatarImage src={session?.user?.image || ""} className="object-cover" />
              <AvatarFallback className="bg-transparent text-white/50">Me</AvatarFallback>
            </Avatar>
            <div className="absolute bottom-0 right-0 bg-blue-500 text-white rounded-full p-1 border-2 border-zinc-950 z-20 shadow-[0_0_10px_rgba(59,130,246,0.5)]">
              <Plus className="h-3 w-3" />
            </div>
          </div>
          <span className="text-xs text-white/50 group-hover:text-white/80 transition-colors">Your story</span>
        </div>
      )}

      {/* Existing Stories */}
      {userStories.map((userStory, index) => {
        // Calculate story ring styles based on seen/unseen
        const hasUnseen = userStory.hasUnseen;
        const isOwner = userStory.user.id === currentUserId;
        
        const ringClass = hasUnseen && !isOwner 
          ? "bg-gradient-to-tr from-purple-500 via-pink-500 to-orange-500" 
          : "bg-white/20"; // Seen state is just a subtle white ring

        return (
          <div 
            key={userStory.user.id}
            className="flex flex-col items-center gap-2 cursor-pointer min-w-[72px] group"
            onClick={() => setSelectedUserStoryIndex(index)}
          >
            <div className="relative">
              {/* Glow Ring for unseen only */}
              {hasUnseen && !isOwner && (
                <div className="absolute -inset-1 bg-gradient-to-tr from-purple-500 via-pink-500 to-orange-500 rounded-full blur-[4px] opacity-70 group-hover:opacity-100 transition duration-300"></div>
              )}
              <div className={`p-[2px] rounded-full relative z-10 ${ringClass}`}>
                <Avatar className="h-[60px] w-[60px] border-[3px] border-zinc-950 object-cover">
                  <AvatarImage src={userStory.user.image || ""} className="object-cover" />
                  <AvatarFallback className="bg-zinc-900 text-white">{userStory.user.username[0].toUpperCase()}</AvatarFallback>
                </Avatar>
              </div>
            </div>
            <span className="text-xs text-white/80 max-w-[70px] truncate text-center font-medium group-hover:text-white transition-colors">
              {isOwner ? "Your story" : userStory.user.username}
            </span>
          </div>
        );
      })}

      <Dialog open={selectedUserStoryIndex !== null} onOpenChange={(open) => { if (!open) setSelectedUserStoryIndex(null); }}>
        <DialogContent className="!fixed !inset-0 !top-0 !left-0 !translate-x-0 !translate-y-0 !max-w-none !max-h-none !m-0 !p-0 bg-black sm:bg-black/95 border-none flex flex-col rounded-none shadow-none overflow-hidden [&>button]:hidden">
          {selectedUserStoryIndex !== null && (
            <StoryViewer 
              userStories={userStories as any} 
              initialUserIndex={selectedUserStoryIndex} 
              currentUserId={currentUserId}
              onClose={() => setSelectedUserStoryIndex(null)}
            />
          )}
        </DialogContent>
      </Dialog>
      
      {/* Story Editor Full Screen UI */}
      <StoryEditor isOpen={isEditorOpen} onClose={() => setIsEditorOpen(false)} />
    </div>
  );
}
