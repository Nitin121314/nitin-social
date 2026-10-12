export default function ActivityLoading() {
  return (
    <div className="mx-auto max-w-4xl py-6 md:py-10 pb-32 px-4 sm:px-6 w-full">
      <div className="mb-8">
        <div className="h-8 md:h-10 w-48 bg-white/10 animate-pulse rounded-md mb-2" />
        <div className="h-4 w-64 bg-white/5 animate-pulse rounded-md" />
      </div>
      
      <div className="flex gap-4 mb-6 border-b border-white/10 pb-4">
        <div className="h-8 w-20 bg-white/10 animate-pulse rounded-full" />
        <div className="h-8 w-20 bg-white/10 animate-pulse rounded-full" />
        <div className="h-8 w-20 bg-white/10 animate-pulse rounded-full" />
      </div>

      <div className="flex flex-col gap-4">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="flex items-center gap-4 p-4 glass-panel rounded-xl">
            <div className="h-10 w-10 bg-white/10 animate-pulse rounded-full" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-3/4 bg-white/10 animate-pulse rounded" />
              <div className="h-3 w-1/4 bg-white/5 animate-pulse rounded" />
            </div>
            <div className="h-12 w-12 bg-white/10 animate-pulse rounded-md" />
          </div>
        ))}
      </div>
    </div>
  );
}
