import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;

    // Fetch all user's content
    const stories = await db.story.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" }
    });

    const posts = await db.post.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: { media: { orderBy: { order: "asc" } } }
    });

    const reels = await db.reel.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" }
    });

    return NextResponse.json({ 
      success: true, 
      data: {
        stories,
        posts,
        reels
      } 
    });
  } catch (error) {
    console.error("[GET /api/profile/highlight-content]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
