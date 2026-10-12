import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";

export async function GET(req: Request, { params }: { params: Promise<{ callId: string }> }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const after = searchParams.get("after");
    const resolvedParams = await params;

    const call = await db.call.findUnique({
      where: { id: resolvedParams.callId }
    });

    if (!call || (call.callerId !== session.user.id && call.receiverId !== session.user.id)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const signals = await db.callSignal.findMany({
      where: {
        callId: resolvedParams.callId,
        senderId: { not: session.user.id },
        ...(after ? { createdAt: { gt: new Date(after) } } : {})
      },
      orderBy: { createdAt: "asc" }
    });

    return NextResponse.json({ signals });
  } catch (error: any) {
    console.error("Error fetching signals:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ callId: string }> }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { type, payload } = await req.json();
    const resolvedParams = await params;

    const signal = await db.callSignal.create({
      data: {
        callId: resolvedParams.callId,
        senderId: session.user.id,
        type,
        payload
      }
    });

    return NextResponse.json({ signal });
  } catch (error: any) {
    console.error("Error creating signal:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
