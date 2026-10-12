"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-black">
      <div className="glass-panel p-8 md:p-12 rounded-3xl border border-red-500/30 shadow-[0_0_30px_rgba(239,68,68,0.15)] max-w-md w-full text-center relative overflow-hidden group">
        <div className="absolute inset-0 bg-gradient-to-br from-red-500/10 to-transparent z-0 pointer-events-none" />
        
        <div className="relative z-10 flex flex-col items-center">
          <div className="p-4 bg-red-500/20 rounded-full border border-red-500/30 mb-6 shadow-inner">
            <AlertTriangle className="h-12 w-12 text-red-500 drop-shadow-[0_0_10px_rgba(239,68,68,0.8)]" />
          </div>
          
          <h2 className="text-2xl font-bold text-white mb-2">Something went wrong!</h2>
          <p className="text-white/60 mb-8 text-sm">
            We encountered an unexpected error. Don't worry, our team has been notified.
          </p>
          
          <Button 
            onClick={() => reset()}
            className="w-full bg-red-500 hover:bg-red-600 text-white rounded-xl py-6 shadow-md transition-all active:scale-95 font-bold"
          >
            Try again
          </Button>
        </div>
      </div>
    </div>
  );
}
