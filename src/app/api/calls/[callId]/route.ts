import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";

const CALL_STATUSES = ["RINGING", "ACCEPTED", "REJECTED", "ENDED", "MISSED"] as const;
type CallStatus = (typeof CALL_STATUSES)[number];

const TERMINAL_STATUSES = new Set<CallStatus>(["REJECTED", "ENDED", "MISSED"]);

const ALLOWED_TRANSITIONS: Record<CallStatus, readonly CallStatus[]> = {
  RINGING: ["ACCEPTED", "REJECTED", "ENDED", "MISSED"],
  ACCEPTED: ["ENDED"],
  REJECTED: [],
  ENDED: [],
  MISSED: [],
};

function isValidCallStatus(value: unknown): value is CallStatus {
  return typeof value === "string" && (CALL_STATUSES as readonly string[]).includes(value);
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

    const call = await db.call.findUnique({
      where: { id: callId },
    });

    if (!call) {
      return NextResponse.json({ error: "Call not found" }, { status: 404 });
    }

    if (call.callerId !== session.user.id && call.receiverId !== session.user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const currentStatus = isValidCallStatus(call.status) ? call.status : null;
    if (!currentStatus || !ALLOWED_TRANSITIONS[currentStatus].includes(status)) {
      return NextResponse.json(
        { error: `Invalid status transition from ${call.status} to ${status}` },
        { status: 400 }
      );
    }

    if ((status === "ACCEPTED" || status === "REJECTED") && session.user.id !== call.receiverId) {
      return NextResponse.json(
        { error: "Only the call recipient can accept or reject a call" },
        { status: 403 }
      );
    }

    const updated = await db.call.update({
      where: { id: callId },
      data: {
        status,
        endedAt: TERMINAL_STATUSES.has(status) ? call.endedAt ?? new Date() : undefined,
      },
    });

    return NextResponse.json({ call: updated });
  } catch (error: unknown) {
    console.error("Error updating call:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
