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

const ALLOWED_AVATAR_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);
const MAX_AVATAR_BYTES = 4.5 * 1024 * 1024;

export default function ProfilePhotoUpload({ currentImageUrl, username, initial }: ProfilePhotoUploadProps) {
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const mimeType = file.type.split(";")[0].trim().toLowerCase();
    if (!ALLOWED_AVATAR_MIME_TYPES.has(mimeType)) {
      toast.error("Unsupported image format. Use JPEG, PNG, WebP, GIF, or AVIF.");
      e.target.value = "";
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      toast.error("Image must be 4.5MB or smaller.");
      e.target.value = "";
      return;
    }

    setLoading(true);
    let uploadedUrl: string | undefined;
    let uploadedDeleteToken: string | undefined;

    try {
      const formData = new FormData();
      formData.append("file", file);

      const uploadRes = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const uploadData = await uploadRes.json().catch(() => null);

      if (
        !uploadRes.ok ||
        !uploadData?.success ||
        uploadData.type !== "IMAGE" ||
        typeof uploadData.url !== "string" ||
        !uploadData.url
      ) {
        throw new Error(uploadData?.error || "Failed to upload profile photo");
      }

      uploadedUrl = uploadData.url;
      uploadedDeleteToken =
        typeof uploadData.deleteToken === "string" ? uploadData.deleteToken : undefined;

      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageUrl: uploadedUrl }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || "Failed to update profile photo");
      }

      toast.success("Profile photo updated successfully!");
      router.refresh();
    } catch (error: unknown) {
      if (uploadedUrl && uploadedDeleteToken) {
        await fetch("/api/upload", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: uploadedUrl, deleteToken: uploadedDeleteToken }),
        }).catch(() => {});
      }
      toast.error(error instanceof Error ? error.message : "An error occurred");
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
