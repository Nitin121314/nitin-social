import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { isBlockedBetween } from "@/server/privacy";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ targetUserId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { targetUserId } = await params;

    // Prevent self-follow
    if (session.user.id === targetUserId) {
      return NextResponse.json({ success: false, error: "Cannot follow yourself" }, { status: 400 });
    }

    // Verify target user exists
    const targetUser = await db.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, profile: { select: { isPrivate: true } } },
    });
    if (!targetUser) {
      return NextResponse.json({ success: false, error: "User not found" }, { status: 404 });
    }

    if (await isBlockedBetween(session.user.id, targetUserId)) {
      return NextResponse.json({ success: false, error: "Cannot follow this user" }, { status: 403 });
    }

    // Prevent duplicate follow (idempotent — if already following, return success)
    const existing = await db.follow.findUnique({
      where: {
        followerId_followingId: {
          followerId:  session.user.id,
          followingId: targetUserId,
        },
      },
    });
    if (existing) {
      return NextResponse.json({
        success: true,
        alreadyFollowing: true,
        status: existing.status,
      });
    }

    const status = targetUser.profile?.isPrivate ? "PENDING" : "ACCEPTED";

    await db.follow.create({
      data: {
        followerId:  session.user.id,
        followingId: targetUserId,
        status,
      },
    });

    import("@/server/notifications").then(({ createNotification }) => {
      createNotification({
        recipientId: targetUserId,
        senderId: session.user.id,
        type: status === "PENDING" ? "FOLLOW_REQUEST" : "FOLLOW",
      }).catch(console.error);
    });

    return NextResponse.json({ success: true, status });
  } catch (err) {
    console.error("[POST /api/users/follow]", err);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ targetUserId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { targetUserId } = await params;

    // Prevent self-operation
    if (session.user.id === targetUserId) {
      return NextResponse.json({ success: false, error: "Invalid operation" }, { status: 400 });
    }

    // Idempotent delete — if record doesn't exist, still return success
    const existing = await db.follow.findUnique({
      where: {
        followerId_followingId: {
          followerId:  session.user.id,
          followingId: targetUserId,
        },
      },
    });

    if (!existing) {
      return NextResponse.json({ success: true, alreadyUnfollowed: true });
    }

    await db.follow.delete({
      where: {
        followerId_followingId: {
          followerId:  session.user.id,
          followingId: targetUserId,
        },
      },
    });

    if (existing.status === "PENDING") {
      await db.notification.deleteMany({
        where: {
          recipientId: targetUserId,
          senderId: session.user.id,
          type: "FOLLOW_REQUEST",
        },
      });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[DELETE /api/users/follow]", err);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
