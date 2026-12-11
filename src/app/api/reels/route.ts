import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { getBlockedUserIds } from "@/server/privacy";
import { z } from "zod";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;
    const [blockedUserIds, mutedRecords, followingRecords] = await Promise.all([
      getBlockedUserIds(userId),
      db.mutedUser.findMany({
        where: { muterId: userId },
        select: { mutedId: true },
      }),
      db.follow.findMany({
        where: { followerId: userId, status: "ACCEPTED" },
        select: { followingId: true },
      }),
    ]);

    const mutedUserIds = mutedRecords.map((r) => r.mutedId);
    const followingIds = followingRecords.map((r) => r.followingId);
    const excludedUserIds = [...new Set([...blockedUserIds, ...mutedUserIds])];

    const reels = await db.reel.findMany({
      orderBy: {
        createdAt: "desc",
      },
      where: {
        ...(excludedUserIds.length > 0 ? { userId: { notIn: excludedUserIds } } : {}),
        user: {
          OR: [
            { profile: { is: null } },
            { profile: { is: { isPrivate: false } } },
            { id: { in: [...followingIds, userId] } },
          ],
        },
      },
      include: {
        user: {
          select: {
            username: true,
            image: true,
          },
        },
        _count: {
          select: {
            likes: true,
            comments: true,
          },
        },
        likes: {
          where: { userId },
        },
        saves: {
          where: { userId },
        },
      },
      take: 10,
    });

    const formattedReels = reels.map(reel => ({
      ...reel,
      isLikedByMe: reel.likes.length > 0,
      isSavedByMe: reel.saves.length > 0,
    }));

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
