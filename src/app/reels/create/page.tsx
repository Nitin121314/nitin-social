"use client";

import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { upload } from "@vercel/blob/client";
import { Loader2, UploadCloud, X, Play, Pause } from "lucide-react";
import { createReelAction } from "@/app/actions/reels";

const ALLOWED_REEL_VIDEO_TYPES: Record<string, "mp4" | "mov" | "webm"> = {
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
};

const MAX_REEL_BYTES = 50 * 1024 * 1024; // 50 MB
const MAX_LOCAL_FALLBACK_BYTES = 4.5 * 1024 * 1024; // Matches /api/upload limit

function createClientUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function readJsonSafe<T>(res: Response): Promise<T | null> {
  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    return null;
  }
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export default function CreateReelPage() {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [isPlaying, setIsPlaying] = useState(true);

  const videoRef = useRef<HTMLVideoElement>(null);
  const router = useRouter();
  const { data: session, status: sessionStatus } = useSession();

  useEffect(() => {
    const currentUrl = previewUrl;
    return () => {
      if (currentUrl) {
        URL.revokeObjectURL(currentUrl);
      }
    };
  }, [previewUrl]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;

    const mimeType = selected.type.split(";")[0].trim().toLowerCase();
    if (!ALLOWED_REEL_VIDEO_TYPES[mimeType]) {
      setError("Unsupported video format. Please select an MP4, MOV, or WebM video.");
      e.target.value = "";
      return;
    }

    if (selected.size === 0) {
      setError("Selected video file is empty.");
      e.target.value = "";
      return;
    }

    if (selected.size > MAX_REEL_BYTES) {
      setError("Video is too large. Maximum size is 50MB.");
      e.target.value = "";
      return;
    }

    setError("");
    setFile(selected);
    const url = URL.createObjectURL(selected);
    setPreviewUrl(url);
    setIsPlaying(true);
  };

  const clearSelection = () => {
    if (loading) return;
    setFile(null);
    setPreviewUrl(null);
    setCaption("");
    setError("");
    setUploadProgress(null);
  };

  const togglePlay = () => {
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
      } else {
        videoRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const handlePublish = async () => {
    if (!file || loading) return;

    if (sessionStatus === "loading") {
      setError("Verifying your session. Please try again in a moment.");
      return;
    }

    const userId = session?.user?.id;
    if (!userId) {
      setError("Please sign in to publish a Reel.");
      return;
    }

    const mimeType = file.type.split(";")[0].trim().toLowerCase();
    const ext = ALLOWED_REEL_VIDEO_TYPES[mimeType];
    if (!ext) {
      setError("Unsupported video format. Please select an MP4, MOV, or WebM video.");
      return;
    }

    if (file.size === 0 || file.size > MAX_REEL_BYTES) {
      setError("Video must be between 1 byte and 50MB.");
      return;
    }

    // Check duration
    if (videoRef.current && videoRef.current.duration > 60) {
      setError("Reels must be 60 seconds or less.");
      return;
    }

    setLoading(true);
    setUploadProgress(0);
    setError("");

    let uploadedUrl = "";
    let uploadedViaDirectBlob = false;
    let fallbackDeleteToken: string | undefined;

    try {
      const pathname = `reels/${userId}/${createClientUuid()}.${ext}`;

      try {
        const blob = await upload(pathname, file, {
          access: "public",
          handleUploadUrl: "/api/reels/upload",
          multipart: true,
          contentType: mimeType,
          clientPayload: JSON.stringify({ contentType: mimeType, size: file.size }),
          onUploadProgress: ({ percentage }) => {
            setUploadProgress(Math.min(100, Math.round(percentage)));
          },
        });
        uploadedUrl = blob.url;
        uploadedViaDirectBlob = true;
      } catch {
        setUploadProgress(null);

        const capabilityRes = await fetch("/api/reels/upload", { method: "GET" }).catch(() => null);
        if (capabilityRes?.status === 401) {
          throw new Error("Please sign in again to publish your Reel.");
        }

        const capabilityData = capabilityRes
          ? await readJsonSafe<{ directUploadAvailable?: boolean }>(capabilityRes)
          : null;

        const blobUnavailableLocally =
          capabilityRes?.status === 503 || capabilityData?.directUploadAvailable === false;

        if (!blobUnavailableLocally) {
          throw new Error("Failed to upload video. Please try again.");
        }

        if (file.size > MAX_LOCAL_FALLBACK_BYTES) {
          throw new Error(
            "Videos larger than 4.5MB require Vercel Blob storage to be configured."
          );
        }

        const formData = new FormData();
        formData.append("file", file);

        const uploadRes = await fetch("/api/upload", {
          method: "POST",
          body: formData,
        });

        const uploadData = await readJsonSafe<{
          success?: boolean;
          url?: string;
          type?: string;
          deleteToken?: string;
          error?: string;
        }>(uploadRes);

        if (!uploadRes.ok || !uploadData?.success || typeof uploadData.url !== "string" || !uploadData.url) {
          if (uploadRes.status === 413) {
            throw new Error("Video exceeds the 4.5MB server upload limit.");
          }
          throw new Error(uploadData?.error || "Failed to upload video. Please try again.");
        }

        uploadedUrl = uploadData.url;
        fallbackDeleteToken =
          typeof uploadData.deleteToken === "string" ? uploadData.deleteToken : undefined;
      }

      setUploadProgress(100);

      // Create Reel Record (with best-effort orphan cleanup if persistence fails)
      try {
        await createReelAction(uploadedUrl, caption);
      } catch (createErr: unknown) {
        if (uploadedViaDirectBlob) {
          await fetch("/api/reels/upload", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: uploadedUrl }),
          }).catch(() => {});
        } else if (fallbackDeleteToken) {
          await fetch("/api/upload", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: uploadedUrl, deleteToken: fallbackDeleteToken }),
          }).catch(() => {});
        }
        throw createErr;
      }

      router.push("/reels");
    } catch (err: unknown) {
      const message = err instanceof Error && err.message ? err.message : "Failed to publish Reel.";
      setError(message);
      setLoading(false);
      setUploadProgress(null);
    }
  };

  return (
    <div className="mx-auto max-w-md py-8 px-4 pb-32 min-h-[100dvh] flex flex-col relative">
      <h1 className="text-2xl font-bold text-white mb-6 tracking-tight">Create Reel</h1>

      {error && (
        <div className="bg-red-500/10 border border-red-500/50 text-red-500 p-4 rounded-xl mb-6 text-sm">
          {error}
        </div>
      )}

      {!previewUrl ? (
        <div className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-white/20 rounded-3xl bg-white/5 hover:bg-white/10 transition-colors cursor-pointer relative">
          <input 
            type="file" 
            accept="video/mp4,video/webm,video/quicktime" 
            className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
            onChange={handleFileSelect}
          />
          <UploadCloud className="w-12 h-12 text-white/50 mb-4" />
          <p className="text-white/80 font-medium">Select a video</p>
          <p className="text-white/40 text-sm mt-2">MP4, WebM or MOV up to 50MB</p>
        </div>
      ) : (
        <div className="flex flex-col gap-6 flex-1">
          <div className="relative aspect-[9/16] w-full max-w-[300px] mx-auto rounded-2xl overflow-hidden bg-black shadow-2xl border border-white/10 group">
            <video 
              ref={videoRef}
              src={previewUrl}
              className="w-full h-full object-cover"
              loop
              autoPlay
              playsInline
              muted // muted for preview to avoid annoying autoplay sound
              onLoadedMetadata={(e) => {
                if (e.currentTarget.duration > 60) {
                  setError("Video must be 60 seconds or less.");
                }
              }}
            />
            
            <button 
              onClick={togglePlay}
              className="absolute inset-0 flex items-center justify-center bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity"
            >
              {isPlaying ? <Pause className="w-12 h-12 text-white" /> : <Play className="w-12 h-12 text-white" />}
            </button>

            <button 
              type="button"
              onClick={clearSelection}
              disabled={loading}
              className="absolute top-4 right-4 p-2 bg-black/50 backdrop-blur-md rounded-full text-white hover:bg-black/70 transition-colors disabled:opacity-40"
              aria-label="Remove selected video"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-white/70 ml-1">Caption</label>
            <Textarea 
              placeholder="Write a caption... #hashtags"
              className="glass-panel border-white/10 text-white placeholder-white/40 resize-none rounded-2xl shadow-inner min-h-[100px]"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              disabled={loading}
            />
          </div>

          {loading && uploadProgress !== null && (
            <div className="w-full space-y-1.5">
              <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-white transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
              <p className="text-xs text-white/60 text-center">
                {uploadProgress < 100 ? `Uploading video (${uploadProgress}%)...` : "Publishing Reel..."}
              </p>
            </div>
          )}

          <Button 
            className="w-full py-6 rounded-2xl bg-white text-black hover:bg-zinc-200 font-bold text-lg mt-auto shadow-[0_0_15px_rgba(255,255,255,0.2)] flex items-center justify-center gap-2"
            onClick={handlePublish}
            disabled={loading || !!error}
          >
            {loading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>
                  {uploadProgress !== null && uploadProgress < 100
                    ? `Uploading ${uploadProgress}%`
                    : "Publishing..."}
                </span>
              </>
            ) : (
              "Publish Reel"
            )}
          </Button>
        </div>
      )}
    </div>
  );
}
