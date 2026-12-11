import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";

const ALLOWED_SIGNAL_TYPES = new Set(["OFFER", "ANSWER", "ICE", "HANGUP"]);
const MAX_SIGNAL_PAYLOAD_BYTES = 65536;

function normalizeSignalPayload(rawPayload: unknown): string | null {
  if (rawPayload === undefined || rawPayload === null) {
    return null;
  }

  let parsedObj: unknown = rawPayload;
  if (typeof rawPayload === "string") {
    const trimmed = rawPayload.trim();
    if (!trimmed) return null;
    try {
      parsedObj = JSON.parse(trimmed);
    } catch {
      return null;
    }
  }

  if (!parsedObj || typeof parsedObj !== "object" || Array.isArray(parsedObj)) {
    return null;
  }

  const serialized = JSON.stringify(parsedObj);
  if (serialized.length > MAX_SIGNAL_PAYLOAD_BYTES) {
    return null;
  }

  return serialized;
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ callId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const after = searchParams.get("after");

    let afterDate: Date | undefined;
    if (after !== null && after !== "") {
      const parsedDate = new Date(after);
      if (Number.isNaN(parsedDate.getTime())) {
        return NextResponse.json({ error: "Invalid 'after' timestamp" }, { status: 400 });
      }
      afterDate = parsedDate;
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

    const signals = await db.callSignal.findMany({
      where: {
        callId,
        senderId: { not: session.user.id },
        ...(afterDate ? { createdAt: { gte: afterDate } } : {}),
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });

    return NextResponse.json({ signals });
  } catch (error: unknown) {
    console.error("Error fetching signals:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(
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

    const { type, payload } = body as { type?: unknown; payload?: unknown };

    if (typeof type !== "string" || !ALLOWED_SIGNAL_TYPES.has(type)) {
      return NextResponse.json(
        { error: "Invalid signal type. Must be OFFER, ANSWER, ICE, or HANGUP" },
        { status: 400 }
      );
    }

    const serializedPayload = normalizeSignalPayload(payload);
    if (!serializedPayload) {
      return NextResponse.json(
        { error: "Signal payload is required and must be a valid JSON object" },
        { status: 400 }
      );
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

    if (type !== "HANGUP" && !["RINGING", "ACCEPTED"].includes(call.status)) {
      return NextResponse.json(
        { error: "Cannot send WebRTC signaling for a call that has already ended" },
        { status: 400 }
      );
    }

    const signal = await db.callSignal.create({
      data: {
        callId,
        senderId: session.user.id,
        type,
        payload: serializedPayload,
      },
    });

    return NextResponse.json({ signal });
  } catch (error: unknown) {
    console.error("Error creating signal:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
