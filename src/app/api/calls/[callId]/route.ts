import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";

export async function PATCH(req: Request, { params }: { params: Promise<{ callId: string }> }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { status } = await req.json();
    const resolvedParams = await params;

    const call = await db.call.findUnique({
      where: { id: resolvedParams.callId }
    });

    if (!call) {
      return NextResponse.json({ error: "Call not found" }, { status: 404 });
    }

    if (call.callerId !== session.user.id && call.receiverId !== session.user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const updated = await db.call.update({
      where: { id: resolvedParams.callId },
      data: {
        status,
        endedAt: ["ENDED", "REJECTED", "MISSED"].includes(status) ? new Date() : undefined
      }
    });

    return NextResponse.json({ call: updated });
  } catch (error: any) {
    console.error("Error updating call:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
