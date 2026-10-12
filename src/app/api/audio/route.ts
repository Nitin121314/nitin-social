import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { EpidemicSoundProvider } from "@/lib/audio/providers/epidemic-sound";

const epidemicProvider = new EpidemicSoundProvider();

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1"));
    const limitParam = parseInt(searchParams.get("limit") || "20");
    const limit = Math.min(50, Math.max(1, limitParam));
    const search = searchParams.get("search") || "";
    const category = searchParams.get("category") || "";
    const language = searchParams.get("language") || "";
    const featured = searchParams.get("featured") === "true";

    const where: any = { isActive: true };

    if (search) {
      where.OR = [
        { title: { contains: search, mode: "insensitive" } },
        { artist: { contains: search, mode: "insensitive" } }
      ];
    }

    if (category) {
      where.category = { equals: category, mode: "insensitive" };
    }

    if (language && language !== "All Languages") {
      where.language = { equals: language, mode: "insensitive" };
    }

    if (featured) {
      where.isFeatured = true;
    }

    // Allocate half limit to local, half to Epidemic (unless one is empty)
    const localLimit = Math.ceil(limit / 2);

    const [localTracks, totalLocal] = await Promise.all([
      db.audioTrack.findMany({
        where,
        take: localLimit,
        skip: (page - 1) * localLimit,
        orderBy: { playCount: "desc" },
        select: {
          id: true,
          title: true,
          artist: true,
          album: true,
          coverUrl: true,
          audioUrl: true,
          duration: true,
          category: true,
          genre: true,
          isFeatured: true,
          licenseType: true,
          licenseSource: true,
          attributionRequired: true,
          attributionText: true,
        }
      }),
      db.audioTrack.count({ where })
    ]);

    // Fetch from Epidemic Sound
    const epidemicLimit = limit - localTracks.length; // fill the rest of the limit
    let epidemicTracks: any[] = [];
    
    // We only fetch from Epidemic Sound if there's space, and maybe page 1
    // (A real paginated merge is complex, we just append Epidemic to local results)
    if (epidemicLimit > 0) {
      epidemicTracks = await epidemicProvider.search(search, {
        category,
        language,
        limit: epidemicLimit
      });
    }

    const combinedTracks = [...localTracks, ...epidemicTracks];
    // Approximate total just for pagination UI (assume Epidemic has 1000s if it returned some)
    const total = totalLocal + (epidemicTracks.length > 0 ? 1000 : 0);

    return NextResponse.json({
      success: true,
      data: {
        tracks: combinedTracks,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit)
        }
      }
    });

  } catch (error) {
    console.error("Audio fetch error:", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
