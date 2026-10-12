import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { z } from "zod";

import { getPersonalizedStories } from "@/server/queries/stories";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const groupedStories = await getPersonalizedStories(session.user.id);

    return NextResponse.json({ 
      success: true, 
      data: groupedStories 
    });
  } catch (error) {
    console.error("Fetch stories error:", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}

const createStorySchema = z.object({
  mediaUrl: z.string().min(1, "Valid media URL is required"),
  type: z.enum(["IMAGE", "VIDEO", "TEXT"]).default("IMAGE"),
  audioTrackId: z.string().optional().nullable(),
  audioStartTime: z.number().optional().nullable(),
  audioEndTime: z.number().optional().nullable(),
  musicVolume: z.number().optional().nullable(),
  originalVolume: z.number().optional().nullable(),
  musicMuted: z.boolean().optional().nullable(),
  originalAudioMuted: z.boolean().optional().nullable(),
  fadeIn: z.boolean().optional().nullable(),
  fadeOut: z.boolean().optional().nullable(),
});

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const result = createStorySchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: { code: "VALIDATION_ERROR", message: result.error.issues[0].message } },
        { status: 400 }
      );
    }

    const { mediaUrl, type, audioTrackId, ...restAudioData } = result.data;

    const finalAudioTrackId = audioTrackId;

    if (finalAudioTrackId) {
      const localTrack = await db.audioTrack.findUnique({
        where: { id: finalAudioTrackId }
      });

      if (!localTrack) {
        // Track is missing locally. Attempt to fetch from Epidemic Sound.
        const { EpidemicSoundProvider } = await import("@/lib/audio/providers/epidemic-sound");
        const epidemicProvider = new EpidemicSoundProvider();
        const epidemicTrack = await epidemicProvider.getTrack(finalAudioTrackId);

        if (!epidemicTrack) {
          return NextResponse.json(
            { success: false, error: { code: "TRACK_NOT_FOUND", message: "Audio track could not be found or imported." } },
            { status: 400 }
          );
        }

        // Create the missing local track so the foreign key constraint passes
        await db.audioTrack.create({
          data: {
            id: epidemicTrack.id,
            title: epidemicTrack.title,
            artist: epidemicTrack.artist,
            album: epidemicTrack.album,
            coverUrl: epidemicTrack.coverUrl,
            audioUrl: epidemicTrack.audioUrl,
            duration: epidemicTrack.duration,
            category: epidemicTrack.category,
            genre: epidemicTrack.genre,
            isActive: epidemicTrack.isActive,
            isFeatured: epidemicTrack.isFeatured,
            playCount: epidemicTrack.playCount,
            licenseType: epidemicTrack.licenseType,
            licenseSource: epidemicTrack.licenseSource,
            attributionRequired: epidemicTrack.attributionRequired,
            attributionText: epidemicTrack.attributionText,
            language: epidemicTrack.language,
            country: epidemicTrack.country,
            region: epidemicTrack.region,
            mood: epidemicTrack.mood,
            releaseYear: epidemicTrack.releaseYear,
            sourceProvider: epidemicTrack.sourceProvider,
            providerTrackId: epidemicTrack.providerTrackId,
            territories: epidemicTrack.territories,
          }
        });
      }
    }

    // 24 hours from now
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24);

    const story = await db.story.create({
      data: {
        userId: session.user.id,
        mediaUrl,
        type,
        expiresAt,
        audioTrackId: finalAudioTrackId,
        ...restAudioData
      }
    });

    return NextResponse.json({ success: true, data: story });
  } catch (error) {
    console.error("Create story error:", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
