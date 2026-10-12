"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";

export default function ActivityError({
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
    <div className="flex-1 flex flex-col items-center justify-center p-8 min-h-[50vh] w-full">
      <AlertTriangle className="h-12 w-12 text-red-500 mb-4" />
      <h2 className="text-xl font-bold text-white mb-2">Could not load activity</h2>
      <p className="text-white/60 mb-6 text-center max-w-md">
        We encountered an error loading your activity history. Please try again.
      </p>
      <button
        onClick={() => reset()}
        className="px-6 py-2 bg-white text-black rounded-full font-semibold hover:bg-white/90 transition-colors"
      >
        Try again
      </button>
    </div>
  );
}
