import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { isBlockedBetween } from "@/server/privacy";

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const conversations = await db.conversation.findMany({
      where: {
        members: {
          some: {
            userId: session.user.id
          }
        }
      },
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                username: true,
                image: true
              }
            }
          }
        },
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1
        }
      },
      orderBy: {
        updatedAt: "desc"
      }
    });

    return NextResponse.json({ success: true, data: conversations });
  } catch (error) {
    console.error("Fetch conversations error:", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}

// Create a new conversation (e.g. starting a new DM)
export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { targetUserId } = body;

    if (!targetUserId || typeof targetUserId !== "string") {
      return NextResponse.json({ success: false, error: "Target user ID required" }, { status: 400 });
    }

    if (targetUserId === session.user.id) {
      return NextResponse.json({ success: false, error: "Cannot message yourself" }, { status: 400 });
    }

    const targetUser = await db.user.findUnique({
      where: { id: targetUserId },
      select: { id: true },
    });

    if (!targetUser) {
      return NextResponse.json({ success: false, error: "User not found" }, { status: 404 });
    }

    if (await isBlockedBetween(session.user.id, targetUserId)) {
      return NextResponse.json({ success: false, error: "You cannot message this user" }, { status: 403 });
    }

    // Check if a 1-on-1 conversation already exists
    const existingConversations = await db.conversation.findMany({
      where: {
        isGroup: false,
        AND: [
          { members: { some: { userId: session.user.id } } },
          { members: { some: { userId: targetUserId } } }
        ]
      }
    });

    if (existingConversations.length > 0) {
      return NextResponse.json({ success: true, data: existingConversations[0] });
    }

    // Create new conversation
    const conversation = await db.conversation.create({
      data: {
        isGroup: false,
        members: {
          create: [
            { userId: session.user.id },
            { userId: targetUserId }
          ]
        }
      }
    });

    return NextResponse.json({ success: true, data: conversation });
  } catch (error) {
    console.error("Create conversation error:", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
