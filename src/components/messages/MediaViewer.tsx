"use client";

import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import { useEffect } from "react";

interface MediaViewerProps {
  url: string;
  type: "image" | "video";
  onClose: () => void;
}

export default function MediaViewer({ url, type, onClose }: MediaViewerProps) {
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [onClose]);

  return (
    <div className="fixed inset-0 bg-black/95 z-[100] flex flex-col items-center justify-center animate-in fade-in duration-200">
      <div className="absolute top-4 right-4 z-10">
        <Button variant="ghost" size="icon" onClick={onClose} className="h-12 w-12 rounded-full bg-white/10 hover:bg-white/20 text-white">
          <X className="h-6 w-6" />
        </Button>
      </div>
      
      <div className="w-full h-full p-4 md:p-12 flex items-center justify-center relative">
        {type === "image" ? (
          <img src={url} alt="Expanded Media" className="max-w-full max-h-full object-contain rounded-lg shadow-2xl" />
        ) : (
          <video src={url} controls autoPlay className="max-w-full max-h-full rounded-lg shadow-2xl outline-none" />
        )}
      </div>
    </div>
  );
}
