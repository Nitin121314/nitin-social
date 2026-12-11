import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";

const CALL_STATUSES = ["RINGING", "ACCEPTED", "REJECTED", "ENDED", "MISSED", "FAILED"] as const;
type CallStatus = (typeof CALL_STATUSES)[number];
type CallOutcome = "ANSWERED" | "MISSED" | "DECLINED" | "CANCELLED" | "FAILED";

const TERMINAL_STATUSES = new Set<CallStatus>(["REJECTED", "ENDED", "MISSED", "FAILED"]);

const ALLOWED_TRANSITIONS: Record<CallStatus, readonly CallStatus[]> = {
  RINGING: ["ACCEPTED", "REJECTED", "ENDED", "MISSED", "FAILED"],
  ACCEPTED: ["ENDED", "FAILED"],
  REJECTED: [],
  ENDED: [],
  MISSED: [],
  FAILED: [],
};

function isValidCallStatus(value: unknown): value is CallStatus {
  return typeof value === "string" && (CALL_STATUSES as readonly string[]).includes(value);
}

function deriveCallOutcome(
  previousStatus: CallStatus,
  nextStatus: CallStatus,
  actorUserId: string,
  callerId: string
): CallOutcome {
  if (nextStatus === "FAILED") {
    return "FAILED";
  }
  if (nextStatus === "MISSED") {
    return "MISSED";
  }
  if (nextStatus === "REJECTED") {
    return "DECLINED";
  }
  if (previousStatus === "ACCEPTED") {
    return "ANSWERED";
  }
  // previousStatus === "RINGING" && nextStatus === "ENDED"
  return actorUserId === callerId ? "CANCELLED" : "DECLINED";
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ callId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { callId } = await params;

    const call = await db.call.findUnique({
      where: { id: callId },
      include: {
        caller: { select: { id: true, username: true, name: true, image: true } },
        receiver: { select: { id: true, username: true, name: true, image: true } },
      },
    });

    if (!call) {
      return NextResponse.json({ error: "Call not found" }, { status: 404 });
    }

    if (call.callerId !== session.user.id && call.receiverId !== session.user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    return NextResponse.json({ call });
  } catch (error: unknown) {
    console.error("Error fetching call:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ callId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    const { status } = body as { status?: unknown };
    if (!isValidCallStatus(status)) {
      return NextResponse.json({ error: "Invalid call status" }, { status: 400 });
    }

    const { callId } = await params;
    const actorUserId = session.user.id;
    const now = new Date();

    const result = await db.$transaction(async (tx) => {
      const existing = await tx.call.findUnique({
        where: { id: callId },
      });

      if (!existing) {
        return { kind: "not_found" as const };
      }

      if (existing.callerId !== actorUserId && existing.receiverId !== actorUserId) {
        return { kind: "forbidden" as const };
      }

      const currentStatus = isValidCallStatus(existing.status) ? existing.status : null;
      if (!currentStatus || !ALLOWED_TRANSITIONS[currentStatus].includes(status)) {
        return {
          kind: "invalid_transition" as const,
          fromStatus: existing.status,
        };
      }

      if ((status === "ACCEPTED" || status === "REJECTED") && actorUserId !== existing.receiverId) {
        return { kind: "recipient_only" as const };
      }

      const isTerminal = TERMINAL_STATUSES.has(status);
      const endedAtValue = isTerminal ? existing.endedAt ?? now : undefined;

      const updatedResult = await tx.call.updateMany({
        where: {
          id: callId,
          status: existing.status,
        },
        data: {
          status,
          updatedAt: now,
          ...(endedAtValue ? { endedAt: endedAtValue } : {}),
        },
      });

      if (updatedResult.count === 0) {
        return { kind: "conflict" as const };
      }

      const updatedCall = await tx.call.findUnique({
        where: { id: callId },
      });

      if (isTerminal) {
        const outcome = deriveCallOutcome(currentStatus, status, actorUserId, existing.callerId);
        const durationSeconds =
          outcome === "ANSWERED"
            ? Math.max(0, Math.round((now.getTime() - existing.updatedAt.getTime()) / 1000))
            : null;

        let conversation = await tx.conversation.findFirst({
          where: {
            isGroup: false,
            AND: [
              { members: { some: { userId: existing.callerId } } },
              { members: { some: { userId: existing.receiverId } } },
            ],
          },
          select: { id: true },
        });

        if (!conversation) {
          conversation = await tx.conversation.create({
            data: {
              isGroup: false,
              members: {
                create: [
                  { userId: existing.callerId },
                  { userId: existing.receiverId },
                ],
              },
            },
            select: { id: true },
          });
        }

        const callEventPayload = {
          callId: existing.id,
          callType: existing.type === "VIDEO" ? "VIDEO" : "AUDIO",
          outcome,
          callerId: existing.callerId,
          receiverId: existing.receiverId,
          durationSeconds,
          startedAt: existing.createdAt.toISOString(),
          endedAt: (endedAtValue ?? now).toISOString(),
        };

        await tx.message.create({
          data: {
            conversationId: conversation.id,
            senderId: existing.callerId,
            content: JSON.stringify(callEventPayload),
            mediaUrl: null,
            mediaType: "call_event",
          },
        });

        await tx.conversation.update({
          where: { id: conversation.id },
          data: { updatedAt: now },
        });
      }

      return { kind: "ok" as const, call: updatedCall };
    });

    if (result.kind === "not_found") {
      return NextResponse.json({ error: "Call not found" }, { status: 404 });
    }
    if (result.kind === "forbidden") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (result.kind === "recipient_only") {
      return NextResponse.json(
        { error: "Only the call recipient can accept or reject a call" },
        { status: 403 }
      );
    }
    if (result.kind === "invalid_transition") {
      return NextResponse.json(
        { error: `Invalid status transition from ${result.fromStatus} to ${status}` },
        { status: 400 }
      );
    }
    if (result.kind === "conflict") {
      return NextResponse.json(
        { error: "Call status changed concurrently" },
        { status: 409 }
      );
    }

    return NextResponse.json({ call: result.call });
  } catch (error: unknown) {
    console.error("Error updating call:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
