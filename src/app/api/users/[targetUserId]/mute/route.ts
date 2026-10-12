import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ targetUserId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { targetUserId } = await params;

    if (session.user.id === targetUserId) {
      return NextResponse.json({ success: false, error: "Cannot mute yourself" }, { status: 400 });
    }

    await db.mutedUser.create({
      data: {
        muterId: session.user.id,
        mutedId: targetUserId,
      }
    });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ targetUserId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { targetUserId } = await params;

    await db.mutedUser.delete({
      where: {
        muterId_mutedId: {
          muterId: session.user.id,
          mutedId: targetUserId,
        }
      }
    });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
