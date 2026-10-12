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
      return NextResponse.json({ success: false, error: "Cannot restrict yourself" }, { status: 400 });
    }

    await db.restrictedUser.create({
      data: {
        restricterId: session.user.id,
        restrictedId: targetUserId,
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

    await db.restrictedUser.delete({
      where: {
        restricterId_restrictedId: {
          restricterId: session.user.id,
          restrictedId: targetUserId,
        }
      }
    });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
