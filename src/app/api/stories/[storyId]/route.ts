import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ storyId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { storyId } = await params;

    const story = await db.story.findUnique({
      where: { id: storyId },
      select: { userId: true }
    });

    if (!story) return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
    if (story.userId !== session.user.id) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

    await db.story.delete({
      where: { id: storyId }
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[DELETE /api/stories/[id]]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
