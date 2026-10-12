export default function FeedLoading() {
  return (
    <div className="mx-auto max-w-xl py-4 md:py-8 pb-32">
      {/* Story Tray Skeleton */}
      <div className="flex gap-4 overflow-hidden mb-8 px-4">
        {[1, 2, 3, 4, 5, 6].map(i => (
          <div key={i} className="flex flex-col items-center gap-2 flex-shrink-0">
            <div className="h-16 w-16 md:h-20 md:w-20 rounded-full border border-white/10 bg-white/5 animate-pulse shadow-inner" />
            <div className="h-3 w-12 bg-white/10 rounded animate-pulse" />
          </div>
        ))}
      </div>
      
      {/* Post Skeleton */}
      {[1, 2, 3].map(i => (
        <div key={i} className="glass-panel w-full max-w-lg mx-auto mb-8 rounded-3xl border border-white/10 p-4">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-10 w-10 rounded-full bg-white/10 animate-pulse border border-white/5" />
            <div className="h-4 w-24 bg-white/10 rounded animate-pulse" />
          </div>
          <div className="w-full aspect-square bg-white/5 rounded-2xl animate-pulse shadow-inner mb-4" />
          <div className="flex gap-4 mb-4">
            <div className="h-8 w-8 rounded-full bg-white/10 animate-pulse" />
            <div className="h-8 w-8 rounded-full bg-white/10 animate-pulse" />
            <div className="h-8 w-8 rounded-full bg-white/10 animate-pulse" />
          </div>
          <div className="space-y-2">
            <div className="h-4 w-1/4 bg-white/10 rounded animate-pulse" />
            <div className="h-4 w-3/4 bg-white/10 rounded animate-pulse" />
          </div>
        </div>
      ))}
    </div>
  );
}
