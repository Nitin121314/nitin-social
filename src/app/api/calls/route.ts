import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";

const ALLOWED_CALL_TYPES = new Set(["AUDIO", "VIDEO"]);

export async function POST(req: Request) {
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

    const { receiverId, type } = body as { receiverId?: unknown; type?: unknown };

    if (typeof receiverId !== "string" || !receiverId.trim() || typeof type !== "string") {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    if (!ALLOWED_CALL_TYPES.has(type)) {
      return NextResponse.json({ error: "Invalid call type. Must be AUDIO or VIDEO" }, { status: 400 });
    }

    if (receiverId === session.user.id) {
      return NextResponse.json({ error: "Cannot call yourself" }, { status: 400 });
    }

    const receiver = await db.user.findUnique({
      where: { id: receiverId },
      select: { id: true },
    });

    if (!receiver) {
      return NextResponse.json({ error: "Recipient not found" }, { status: 404 });
    }

    const blockCheck = await db.blockedUser.findFirst({
      where: {
        OR: [
          { blockerId: session.user.id, blockedId: receiverId },
          { blockerId: receiverId, blockedId: session.user.id },
        ],
      },
      select: { id: true },
    });

    if (blockCheck) {
      return NextResponse.json({ error: "You cannot call this user" }, { status: 403 });
    }

    const call = await db.call.create({
      data: {
        callerId: session.user.id,
        receiverId,
        type,
        status: "RINGING",
      },
    });

    return NextResponse.json({ call });
  } catch (error: unknown) {
    console.error("Error creating call:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const call = await db.call.findFirst({
      where: {
        OR: [
          { receiverId: session.user.id },
          { callerId: session.user.id },
        ],
        status: { in: ["RINGING", "ACCEPTED"] },
      },
      include: {
        caller: { select: { id: true, username: true, name: true, image: true } },
        receiver: { select: { id: true, username: true, name: true, image: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ call });
  } catch (error: unknown) {
    console.error("Error fetching call:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
