import ffmpegPath from "ffmpeg-static";
import { existsSync } from "fs";

/**
 * Phase 5B.1: Server-side preflight check for FFmpeg.
 * This file is strictly for server-side usage and should never be imported by client components,
 * ensuring that the executable path is never leaked to the browser bundle.
 */
export function verifyFfmpegPreflight(): boolean {
  try {
    if (!ffmpegPath) {
      console.error("[Phase 5B Preflight] ffmpeg-static returned a null/undefined path.");
      return false;
    }

    const binaryExists = existsSync(ffmpegPath);
    
    if (binaryExists) {
      console.log("[Phase 5B Preflight] FFmpeg binary resolved and exists on server.");
      return true;
    } else {
      console.error("[Phase 5B Preflight] FFmpeg binary path was provided but file does not exist on disk.");
      return false;
    }
  } catch (error) {
    console.error("[Phase 5B Preflight] Exception during preflight check:", error);
    return false;
  }
}
