import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { getBlockedUserIds } from "@/server/privacy";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const blockedIds = await getBlockedUserIds(session.user.id);

    const requests = await db.follow.findMany({
      where: {
        followingId: session.user.id,
        status: "PENDING",
        ...(blockedIds.length > 0 ? { followerId: { notIn: blockedIds } } : {}),
      },
      select: {
        id: true,
        followerId: true,
        createdAt: true,
        follower: {
          select: {
            id: true,
            username: true,
            name: true,
            image: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ success: true, data: requests });
  } catch (error) {
    console.error("[GET /api/follow-requests]", error);
    return NextResponse.json(
      { success: false, error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
