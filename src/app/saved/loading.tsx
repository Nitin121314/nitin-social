import { Bookmark } from "lucide-react";

export default function SavedLoading() {
  return (
    <div className="mx-auto max-w-4xl py-6 md:py-10 pb-32 px-4 sm:px-6 w-full">
      <div className="mb-8">
        <div className="h-8 md:h-10 w-32 bg-white/10 animate-pulse rounded-md mb-2" />
        <div className="h-4 w-48 bg-white/5 animate-pulse rounded-md" />
      </div>
      
      <div className="flex justify-center gap-4 mb-6">
        <div className="h-10 w-24 bg-white/10 animate-pulse rounded-full" />
        <div className="h-10 w-24 bg-white/10 animate-pulse rounded-full" />
        <div className="h-10 w-24 bg-white/10 animate-pulse rounded-full" />
      </div>

      <div className="grid grid-cols-3 gap-1 md:gap-2">
        {[...Array(6)].map((_, i) => (
          <div key={i} className="aspect-square bg-white/5 animate-pulse rounded-sm" />
        ))}
      </div>
    </div>
  );
}
