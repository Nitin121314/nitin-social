"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PlusSquare } from "lucide-react";
import { ComposerProvider } from "./composer/ComposerContext";
import { CreatePostFlow } from "./composer/CreatePostFlow";

export function CreatePostModal({ showLabel }: { showLabel?: boolean } = {}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {/* @ts-expect-error -- DialogTrigger Radix type issues */}
      <DialogTrigger asChild>
        <button
          type="button"
          className={`shrink-0 text-white hover:bg-white/10 transition-colors inline-flex items-center justify-start group ${
            showLabel ? 'w-full h-12 px-3 rounded-xl' : 'h-10 w-10 rounded-full justify-center p-0'
          }`}
          aria-label="Create new post"
        >
          <PlusSquare className={`h-6 w-6 ${!showLabel && 'shrink-0'}`} />
          {showLabel && <span className="ml-4 text-base font-medium hidden lg:block group-hover:scale-105 transition-transform">Create</span>}
        </button>
      </DialogTrigger>
      
      <DialogContent className="p-0 border-none bg-transparent max-w-none w-auto flex justify-center items-center overflow-visible shadow-none [&>button]:hidden">
        <ComposerProvider>
          <CreatePostFlow onComplete={() => setOpen(false)} />
        </ComposerProvider>
      </DialogContent>
    </Dialog>
  );
}
