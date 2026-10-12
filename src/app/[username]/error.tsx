"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "next/link";

export default function ProfileError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[Profile error]", error);
  }, [error]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-4">
      <div className="glass-panel p-10 rounded-3xl border border-red-500/20 shadow-3d max-w-sm w-full text-center relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-red-500/5 to-transparent z-0 pointer-events-none" />
        <div className="relative z-10 flex flex-col items-center gap-6">
          <div className="p-4 bg-red-500/10 rounded-full border border-red-500/20">
            <AlertTriangle className="h-10 w-10 text-red-400" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white mb-2">Profile Unavailable</h2>
            <p className="text-white/60 text-sm leading-relaxed">
              We couldn&apos;t load this profile. Please try again.
            </p>
          </div>
          <div className="flex flex-col gap-3 w-full">
            <Button
              onClick={reset}
              className="w-full bg-white text-black hover:bg-zinc-200 rounded-xl font-bold h-11 flex items-center justify-center gap-2"
            >
              <RefreshCw className="h-4 w-4" />
              Try Again
            </Button>
            <Link href="/explore" className="w-full">
              <Button variant="ghost" className="w-full text-white/60 hover:text-white rounded-xl h-11">
                Explore People
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
