import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { receiverId, type } = await req.json();

    if (!receiverId || !type) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const call = await db.call.create({
      data: {
        callerId: session.user.id,
        receiverId,
        type,
        status: "RINGING"
      }
    });

    return NextResponse.json({ call });
  } catch (error: any) {
    console.error("Error creating call:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const call = await db.call.findFirst({
      where: {
        OR: [
          { receiverId: session.user.id },
          { callerId: session.user.id }
        ],
        status: { in: ["RINGING", "ACCEPTED"] }
      },
      include: {
        caller: { select: { id: true, username: true, name: true, image: true } },
        receiver: { select: { id: true, username: true, name: true, image: true } }
      },
      orderBy: { createdAt: 'desc' }
    });

    return NextResponse.json({ call });
  } catch (error: any) {
    console.error("Error fetching call:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
