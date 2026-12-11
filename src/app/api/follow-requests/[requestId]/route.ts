import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { isBlockedBetween } from "@/server/privacy";
import { createNotification } from "@/server/notifications";

const ALLOWED_ACTIONS = new Set(["ACCEPT", "DECLINE"]);

async function handleFollowRequestAction(
  req: Request,
  { params }: { params: Promise<{ requestId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { requestId } = await params;
    if (!requestId || typeof requestId !== "string") {
      return NextResponse.json({ success: false, error: "Invalid request ID" }, { status: 400 });
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
    }

    const action =
      body && typeof body === "object" && !Array.isArray(body)
        ? (body as { action?: unknown }).action
        : undefined;

    if (typeof action !== "string" || !ALLOWED_ACTIONS.has(action)) {
      return NextResponse.json(
        { success: false, error: "Invalid action. Must be ACCEPT or DECLINE" },
        { status: 400 }
      );
    }

    const followRequest = await db.follow.findUnique({
      where: { id: requestId },
      select: {
        id: true,
        followerId: true,
        followingId: true,
        status: true,
      },
    });

    if (!followRequest) {
      return NextResponse.json(
        { success: false, error: "Follow request not found" },
        { status: 404 }
      );
    }

    // Only the target private-account owner may accept or decline
    if (followRequest.followingId !== session.user.id) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    if (followRequest.status !== "PENDING") {
      return NextResponse.json(
        { success: false, error: "Follow request is no longer pending" },
        { status: 409 }
      );
    }

    if (action === "ACCEPT") {
      if (await isBlockedBetween(session.user.id, followRequest.followerId)) {
        return NextResponse.json(
          { success: false, error: "Cannot accept follow request from this user" },
          { status: 403 }
        );
      }

      const accepted = await db.$transaction(async (tx) => {
        const res = await tx.follow.updateMany({
          where: {
            id: followRequest.id,
            followingId: session.user.id,
            status: "PENDING",
          },
          data: { status: "ACCEPTED" },
        });

        if (res.count !== 1) {
          return false;
        }

        await tx.notification.deleteMany({
          where: {
            recipientId: session.user.id,
            senderId: followRequest.followerId,
            type: "FOLLOW_REQUEST",
          },
        });

        return true;
      });

      if (!accepted) {
        return NextResponse.json(
          { success: false, error: "Follow request is no longer pending" },
          { status: 409 }
        );
      }

      await createNotification({
        recipientId: followRequest.followerId,
        senderId: session.user.id,
        type: "FOLLOW_ACCEPTED",
      }).catch(console.error);

      return NextResponse.json({ success: true, status: "ACCEPTED" });
    }

    // DECLINE: delete ONLY the PENDING Follow row owned by session.user.id
    const declined = await db.$transaction(async (tx) => {
      const res = await tx.follow.deleteMany({
        where: {
          id: followRequest.id,
          followingId: session.user.id,
          status: "PENDING",
        },
      });

      if (res.count !== 1) {
        return false;
      }

      await tx.notification.deleteMany({
        where: {
          recipientId: session.user.id,
          senderId: followRequest.followerId,
          type: "FOLLOW_REQUEST",
        },
      });

      return true;
    });

    if (!declined) {
      return NextResponse.json(
        { success: false, error: "Follow request is no longer pending" },
        { status: 409 }
      );
    }

    return NextResponse.json({ success: true, status: "DECLINED" });
  } catch (error) {
    console.error("[POST /api/follow-requests/[requestId]]", error);
    return NextResponse.json(
      { success: false, error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ requestId: string }> }
) {
  return handleFollowRequestAction(req, context);
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ requestId: string }> }
) {
  return handleFollowRequestAction(req, context);
}
