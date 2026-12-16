import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { getReels } from "@/server/queries/reels";
import { z } from "zod";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const formattedReels = await getReels(session.user.id, 0, 10);

    return NextResponse.json({ success: true, data: formattedReels });
  } catch (error) {
    console.error("Fetch reels error:", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}

const createReelSchema = z.object({
  videoUrl: z.string().url("Valid video URL is required"),
  caption: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const result = createReelSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: { code: "VALIDATION_ERROR", message: result.error.issues[0].message } },
        { status: 400 }
      );
    }

    const { videoUrl, caption } = result.data;

    const reel = await db.reel.create({
      data: {
        userId: session.user.id,
        videoUrl,
        caption,
      }
    });

    return NextResponse.json({ success: true, data: reel });
  } catch (error) {
    console.error("Create reel error:", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
