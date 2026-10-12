import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { EpidemicSoundProvider } from "@/lib/audio/providers/epidemic-sound";

const epidemicProvider = new EpidemicSoundProvider();

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return new NextResponse("Unauthorized", { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const provider = searchParams.get("provider");
    const trackId = searchParams.get("id");

    if (!provider || !trackId) {
      return new NextResponse("Missing parameters", { status: 400 });
    }

    if (provider === "epidemic") {
      const previewUrl = await epidemicProvider.preview(trackId);
      if (!previewUrl) {
        return new NextResponse("Preview not found or forbidden", { status: 404 });
      }
      return NextResponse.redirect(previewUrl);
    }

    return new NextResponse("Unsupported provider", { status: 400 });
  } catch (error) {
    console.error("Audio preview error:", error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
