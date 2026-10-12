"use client";

import { useState } from "react";
import { Clock, Archive } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { StoryViewer } from "@/components/feed/StoryViewer";

interface ArchiveStory {
  id: string;
  mediaUrl: string;
  type: string;
  expiresAt: string | Date;
  createdAt: string | Date;
}

interface StoryArchiveProps {
  stories: ArchiveStory[];
  user: {
    id: string;
    username: string;
    image: string | null;
  };
}

function isExpired(expiresAt: string | Date): boolean {
  const exp = typeof expiresAt === "string" ? new Date(expiresAt) : expiresAt;
  return exp <= new Date();
}

function formatRelativeDate(date: string | Date): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function StoryArchive({ stories, user }: StoryArchiveProps) {
  const [viewingIndex, setViewingIndex] = useState<number | null>(null);

  const active  = stories.filter(s => !isExpired(s.expiresAt));
  const expired = stories.filter(s =>  isExpired(s.expiresAt));

  if (stories.length === 0) {
    return (
      <div className="py-24 text-center glass-panel rounded-3xl border border-white/5 px-8">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border border-white/20 bg-white/5 mb-6">
          <Archive className="h-10 w-10 text-white/30" />
        </div>
        <h2 className="text-2xl font-bold text-white mb-3">No Stories Yet</h2>
        <p className="text-white/50">Stories you publish will appear here even after they expire.</p>
      </div>
    );
  }

  // Build flat ordered list for the viewer: active first, then expired
  const orderedForViewer = [...active, ...expired];

  const viewerStories = orderedForViewer.map(s => ({
    id: s.id,
    mediaUrl: s.mediaUrl,
    type: s.type,
    createdAt: typeof s.createdAt === "string" ? s.createdAt : s.createdAt.toISOString(),
    // Use a far-future expiry so the StoryViewer never treats archive entries as expired
    expiresAt: "2099-12-31T23:59:59.000Z",
    isSeen: true,
  }));

  function openViewer(storyId: string) {
    const idx = orderedForViewer.findIndex(s => s.id === storyId);
    if (idx !== -1) setViewingIndex(idx);
  }

  return (
    <>
      <div className="space-y-8">
        {/* Active stories section */}
        {active.length > 0 && (
          <section>
            <div className="flex items-center gap-2 mb-4">
              <div className="h-1.5 w-1.5 rounded-full bg-blue-400" />
              <span className="text-white/50 text-[11px] font-semibold uppercase tracking-widest">
                Active — visible to followers ({active.length})
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1 md:gap-2">
              {active.map(story => (
                <ArchiveCard
                  key={story.id}
                  story={story}
                  isExpired={false}
                  onClick={() => openViewer(story.id)}
                />
              ))}
            </div>
          </section>
        )}

        {/* Expired stories section */}
        {expired.length > 0 && (
          <section>
            <div className="flex items-center gap-2 mb-4">
              <div className="h-1.5 w-1.5 rounded-full bg-white/20" />
              <span className="text-white/50 text-[11px] font-semibold uppercase tracking-widest">
                Expired — only visible to you ({expired.length})
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1 md:gap-2">
              {expired.map(story => (
                <ArchiveCard
                  key={story.id}
                  story={story}
                  isExpired={true}
                  onClick={() => openViewer(story.id)}
                />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Viewer */}
      <Dialog
        open={viewingIndex !== null}
        onOpenChange={open => { if (!open) setViewingIndex(null); }}
      >
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-[400px] h-[85vh] p-0 bg-black border-white/10 flex items-center justify-center backdrop-blur-xl shadow-3d overflow-hidden rounded-2xl [&>button]:hidden"
        >
          {viewingIndex !== null && (
            <StoryViewer
              userStories={[{
                user,
                hasUnseen: false,
                stories: viewerStories,
              }]}
              initialUserIndex={0}
              currentUserId={user.id}
              onClose={() => setViewingIndex(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

// ── Archive card ────────────────────────────────────────────────────────────

interface ArchiveCardProps {
  story: ArchiveStory;
  isExpired: boolean;
  onClick: () => void;
}

function ArchiveCard({ story, isExpired, onClick }: ArchiveCardProps) {
  const isVideo = story.type === "VIDEO";

  return (
    <button
      onClick={onClick}
      className={[
        "relative aspect-[9/16] overflow-hidden rounded-md bg-zinc-900",
        "border transition-colors cursor-pointer group",
        isExpired ? "border-white/5" : "border-blue-500/30",
      ].join(" ")}
    >
      {isVideo ? (
        // eslint-disable-next-line jsx-a11y/media-has-caption
        <video
          src={story.mediaUrl}
          className="w-full h-full object-cover"
          preload="metadata"
          muted
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={story.mediaUrl}
          alt="Story"
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      )}

      {/* Dark gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent pointer-events-none" />

      {/* Expired badge */}
      {isExpired && (
        <div className="absolute top-1.5 left-1.5 flex items-center gap-1 bg-black/60 rounded-full px-2 py-0.5">
          <Clock className="w-2.5 h-2.5 text-white/60" />
          <span className="text-[9px] text-white/60 font-medium">Expired</span>
        </div>
      )}

      {/* Relative date */}
      <div className="absolute bottom-1.5 left-0 right-0 px-2 text-center">
        <span className="text-[10px] text-white/70 font-medium">
          {formatRelativeDate(story.createdAt)}
        </span>
      </div>

      {/* Hover play indicator */}
      <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
        <div className="w-10 h-10 rounded-full bg-black/60 flex items-center justify-center">
          <svg className="w-4 h-4 text-white ml-0.5" viewBox="0 0 24 24" fill="currentColor">
            <path d="M8 5v14l11-7z" />
          </svg>
        </div>
      </div>
    </button>
  );
}
