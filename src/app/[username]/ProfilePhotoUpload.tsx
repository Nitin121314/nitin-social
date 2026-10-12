"use client";

import { useState, useRef } from "react";
import { Camera, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

interface ProfilePhotoUploadProps {
  currentImageUrl: string | null;
  username: string;
  initial: string;
  isPrivate: boolean;
}

export default function ProfilePhotoUpload({ currentImageUrl, username, initial, isPrivate }: ProfilePhotoUploadProps) {
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error("Image must be smaller than 10MB.");
      return;
    }

    setLoading(true);

    try {
      // Convert to base64
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64Data = reader.result as string;

        // Use the existing /api/profile endpoint to update
        const res = await fetch("/api/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageDataUrl: base64Data }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to update profile photo");

        toast.success("Profile photo updated successfully!");
        router.refresh();
      };
      
      reader.onerror = () => {
        throw new Error("Failed to read file");
      };

      reader.readAsDataURL(file);
    } catch (error: any) {
      toast.error(error.message || "An error occurred");
    } finally {
      setLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <div className="relative group/avatar cursor-pointer inline-block z-10" onClick={() => !loading && fileInputRef.current?.click()}>
      <div className="absolute -inset-2 bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 rounded-full blur-md opacity-40 group-hover/avatar:opacity-80 transition duration-500" />
      
      <Avatar className="h-28 w-28 md:h-36 md:w-36 border-[3px] border-black relative z-10 shadow-2xl">
        <AvatarImage src={currentImageUrl ?? ""} alt={username} className="object-cover" />
        <AvatarFallback className="text-4xl uppercase bg-zinc-800 text-white font-bold">
          {initial}
        </AvatarFallback>
      </Avatar>

      {/* Hover Overlay */}
      <div className="absolute inset-0 bg-black/60 rounded-full opacity-0 group-hover/avatar:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1 z-20">
        {loading ? (
          <Loader2 className="h-6 w-6 text-white animate-spin" />
        ) : (
          <>
            <Camera className="h-6 w-6 text-white" />
            <span className="text-[10px] font-bold text-white uppercase tracking-wider text-center px-2">
              {currentImageUrl ? "Change Photo" : "Add Photo"}
            </span>
          </>
        )}
      </div>

      <input 
        type="file" 
        accept="image/jpeg,image/png,image/webp,image/gif,image/avif" 
        className="hidden" 
        ref={fileInputRef} 
        onChange={handleFileChange} 
      />
    </div>
  );
}
