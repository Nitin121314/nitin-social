"use client";

import { useState, useRef, useTransition, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Camera, Loader2, Check, X } from "lucide-react";

interface InitialData {
  name: string;
  username: string;
  bio: string;
  website: string;
  gender: string;
  isPrivate: boolean;
  image: string;
}

const ALLOWED_AVATAR_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);
const MAX_AVATAR_BYTES = 4.5 * 1024 * 1024;

export default function EditProfileModal({ initialData }: { initialData: InitialData }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  // Form state
  const [name, setName]         = useState(initialData.name);
  const [username, setUsername] = useState(initialData.username);
  const [bio, setBio]           = useState(initialData.bio);
  const [website, setWebsite]   = useState(initialData.website);
  const [gender, setGender]     = useState(initialData.gender);
  const [isPrivate, setIsPrivate] = useState(initialData.isPrivate);
  const [imagePreview, setImagePreview] = useState(initialData.image);
  const [selectedAvatarFile, setSelectedAvatarFile] = useState<File | null>(null);
  const [error, setError]       = useState("");
  const [success, setSuccess]   = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewObjectUrlRef = useRef<string | null>(null);

  const revokePreviewObjectUrl = () => {
    if (previewObjectUrlRef.current) {
      URL.revokeObjectURL(previewObjectUrlRef.current);
      previewObjectUrlRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (previewObjectUrlRef.current) {
        URL.revokeObjectURL(previewObjectUrlRef.current);
      }
    };
  }, []);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const mimeType = file.type.split(";")[0].trim().toLowerCase();
    if (!ALLOWED_AVATAR_MIME_TYPES.has(mimeType)) {
      setError("Unsupported image format. Use JPEG, PNG, WebP, GIF, or AVIF.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setError("Image must be 4.5 MB or smaller.");
      e.target.value = "";
      return;
    }

    setError("");
    revokePreviewObjectUrl();
    const objectUrl = URL.createObjectURL(file);
    previewObjectUrlRef.current = objectUrl;
    setImagePreview(objectUrl);
    setSelectedAvatarFile(file);
  };

  const handleSave = () => {
    setError("");
    setSuccess(false);

    // Client-side validation
    if (!username.trim()) { setError("Username is required."); return; }
    if (!/^[a-z0-9._]{3,30}$/.test(username.trim().toLowerCase())) {
      setError("Username must be 3–30 characters: letters, numbers, dots or underscores only.");
      return;
    }

    startTransition(async () => {
      let uploadedImageUrl: string | undefined;
      let uploadedDeleteToken: string | undefined;

      try {
        if (selectedAvatarFile) {
          const formData = new FormData();
          formData.append("file", selectedAvatarFile);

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
            setError(uploadData?.error || "Failed to upload photo. Please try again.");
            return;
          }

          uploadedImageUrl = uploadData.url;
          uploadedDeleteToken =
            typeof uploadData.deleteToken === "string" ? uploadData.deleteToken : undefined;
        }

        const res = await fetch("/api/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name:      name.trim(),
            username:  username.trim().toLowerCase(),
            bio:       bio.trim(),
            website:   website.trim(),
            gender:    gender.trim(),
            isPrivate,
            ...(uploadedImageUrl !== undefined ? { imageUrl: uploadedImageUrl } : {}),
          }),
        });

        const data = await res.json().catch(() => null);
        if (!res.ok) {
          if (uploadedImageUrl && uploadedDeleteToken) {
            await fetch("/api/upload", {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ url: uploadedImageUrl, deleteToken: uploadedDeleteToken }),
            }).catch(() => {});
          }
          setError(data?.error ?? "Failed to save. Please try again.");
          return;
        }

        setSuccess(true);
        // Navigate to new username if it changed
        const newUsername = data?.user?.username ?? username.trim().toLowerCase();
        setTimeout(() => {
          setOpen(false);
          router.push(`/${newUsername}`);
          router.refresh(); // revalidate server components
        }, 800);
      } catch {
        if (uploadedImageUrl && uploadedDeleteToken) {
          await fetch("/api/upload", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: uploadedImageUrl, deleteToken: uploadedDeleteToken }),
          }).catch(() => {});
        }
        setError("Network error. Please try again.");
      }
    });
  };

  const handleOpenChange = (o: boolean) => {
    if (!o) {
      // Reset to initial values when closing without saving
      revokePreviewObjectUrl();
      setName(initialData.name);
      setUsername(initialData.username);
      setBio(initialData.bio);
      setWebsite(initialData.website);
      setGender(initialData.gender);
      setIsPrivate(initialData.isPrivate);
      setImagePreview(initialData.image);
      setSelectedAvatarFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setError("");
      setSuccess(false);
    }
    setOpen(o);
  };

  const displayName = name || username || "?";

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger >
        <Button
          variant="secondary"
          className="h-9 font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/10 rounded-xl transition-all shadow-sm"
        >
          Edit Profile
        </Button>
      </DialogTrigger>

      <DialogContent className="bg-zinc-900 border border-white/10 text-white rounded-3xl max-w-md w-full p-0 overflow-hidden shadow-3d">
        <DialogHeader className="p-6 pb-0">
          <DialogTitle className="text-xl font-bold text-white">Edit Profile</DialogTitle>
        </DialogHeader>

        <div className="p-6 space-y-6 overflow-y-auto max-h-[80vh]">

          {/* Photo picker */}
          <div className="flex flex-col items-center gap-3">
            <div className="relative group cursor-pointer" onClick={() => fileInputRef.current?.click()}>
              <div className="absolute -inset-1.5 bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 rounded-full blur opacity-40 group-hover:opacity-70 transition duration-300" />
              <Avatar className="h-24 w-24 border-2 border-black relative z-10">
                <AvatarImage src={imagePreview} alt={displayName} className="object-cover" />
                <AvatarFallback className="text-3xl bg-zinc-800 text-white font-bold">
                  {displayName[0]?.toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity rounded-full z-20 flex items-center justify-center">
                <Camera className="h-6 w-6 text-white" />
              </div>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="text-blue-400 hover:text-blue-300 text-sm font-semibold transition-colors"
            >
              Change Photo
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
              className="hidden"
              onChange={handleFileSelect}
            />
          </div>

          {/* Name */}
          <div className="space-y-2">
            <Label className="text-white/70 text-sm">Display Name</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              maxLength={60}
              className="bg-white/5 border-white/10 text-white placeholder:text-white/30 rounded-xl h-11 focus:border-white/30"
            />
          </div>

          {/* Username */}
          <div className="space-y-2">
            <Label className="text-white/70 text-sm">Username</Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40 text-sm">@</span>
              <Input
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase())}
                placeholder="username"
                maxLength={30}
                className="bg-white/5 border-white/10 text-white placeholder:text-white/30 rounded-xl h-11 pl-7 focus:border-white/30"
              />
            </div>
            <p className="text-white/30 text-xs px-1">Letters, numbers, dots, underscores (3–30 characters)</p>
          </div>

          {/* Bio */}
          <div className="space-y-2">
            <Label className="text-white/70 text-sm">Bio</Label>
            <Textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell the world about yourself..."
              maxLength={500}
              rows={3}
              className="bg-white/5 border-white/10 text-white placeholder:text-white/30 rounded-xl resize-none focus:border-white/30"
            />
            <p className="text-white/30 text-xs text-right px-1">{bio.length}/500</p>
          </div>

          {/* Website */}
          <div className="space-y-2">
            <Label className="text-white/70 text-sm">Website</Label>
            <Input
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://yourwebsite.com"
              type="url"
              className="bg-white/5 border-white/10 text-white placeholder:text-white/30 rounded-xl h-11 focus:border-white/30"
            />
          </div>

          {/* Gender */}
          <div className="space-y-2">
            <Label className="text-white/70 text-sm">Gender</Label>
            <Input
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              placeholder="Optional"
              maxLength={40}
              className="bg-white/5 border-white/10 text-white placeholder:text-white/30 rounded-xl h-11 focus:border-white/30"
            />
          </div>

          {/* Private toggle */}
          <div className="flex items-center justify-between py-2 px-1">
            <div>
              <p className="text-white font-medium text-sm">Private Account</p>
              <p className="text-white/40 text-xs">Only approved followers can see your posts</p>
            </div>
            <button
              type="button"
              onClick={() => setIsPrivate(!isPrivate)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${
                isPrivate ? "bg-blue-500" : "bg-white/20"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow ${
                  isPrivate ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {/* Error */}
          {error && (
            <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">
              <X className="h-4 w-4 text-red-400 flex-shrink-0" />
              <p className="text-red-400 text-sm">{error}</p>
            </div>
          )}

          {/* Success */}
          {success && (
            <div className="flex items-center gap-2 bg-green-500/10 border border-green-500/20 rounded-xl px-4 py-3">
              <Check className="h-4 w-4 text-green-400 flex-shrink-0" />
              <p className="text-green-400 text-sm">Profile updated successfully!</p>
            </div>
          )}

          {/* Save button */}
          <Button
            onClick={handleSave}
            disabled={isPending || success}
            className="w-full h-12 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold transition-all active:scale-95 shadow-md"
          >
            {isPending ? (
              <span className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" /> Saving…
              </span>
            ) : success ? (
              <span className="flex items-center gap-2">
                <Check className="h-4 w-4" /> Saved!
              </span>
            ) : (
              "Save Changes"
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
