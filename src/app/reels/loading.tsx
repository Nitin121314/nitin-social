export default function ReelsLoading() {
  return (
    <div className="fixed inset-0 bg-black z-0 flex items-center justify-center">
      {/* 3D Skeleton for Reels */}
      <div className="relative h-[100dvh] w-full max-w-md mx-auto bg-zinc-950 flex items-center justify-center overflow-hidden">
        
        {/* Pulsing gradient background */}
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-900 to-zinc-950 animate-pulse" />
        
        {/* Simulated right-side actions skeleton */}
        <div className="absolute right-4 bottom-28 md:bottom-6 flex flex-col items-center gap-5 z-10">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex flex-col items-center gap-1">
              <div className="p-3 rounded-full bg-white/5 border border-white/5 shadow-inner h-14 w-14 animate-pulse"></div>
              <div className="h-3 w-8 bg-white/10 rounded animate-pulse mt-1"></div>
            </div>
          ))}
          <div className="mt-4 h-10 w-10 rounded-full border-2 border-white/10 bg-white/5 animate-pulse"></div>
        </div>

        {/* Simulated bottom user info skeleton */}
        <div className="absolute bottom-28 md:bottom-6 left-4 flex flex-col gap-4 z-10 w-2/3">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-full bg-white/10 animate-pulse border-2 border-white/5" />
            <div className="flex flex-col gap-2 flex-1">
              <div className="h-4 w-32 bg-white/10 rounded animate-pulse"></div>
              <div className="h-6 w-20 bg-white/10 rounded-full animate-pulse"></div>
            </div>
          </div>
          
          <div className="space-y-2">
            <div className="h-4 w-full bg-white/10 rounded animate-pulse"></div>
            <div className="h-4 w-4/5 bg-white/10 rounded animate-pulse"></div>
          </div>
          
          <div className="h-8 w-48 bg-white/10 rounded-full animate-pulse mt-2 border border-white/5"></div>
        </div>

      </div>
    </div>
  );
}
