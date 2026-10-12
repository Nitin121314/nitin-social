import { NextResponse } from "next/server";
import { db } from "@/server/db/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

export async function GET(request: Request, context: { params: Promise<{ conversationId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;
  const { conversationId } = await context.params;
  
  const { searchParams } = new URL(request.url);
  const afterStr = searchParams.get("after");

  // Verify membership
  const member = await db.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
  });

  if (!member) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Update lastReadAt since they are fetching messages
  await db.conversationMember.update({
    where: { id: member.id },
    data: { lastReadAt: new Date() },
  });

  // Fetch messages
  const whereClause: any = { conversationId };
  if (afterStr) {
    whereClause.createdAt = { gt: new Date(afterStr) };
  }

  const messages = await db.message.findMany({
    where: whereClause,
    orderBy: { createdAt: "asc" },
    take: 50,
    include: {
      sender: {
        select: { id: true, username: true, image: true },
      },
      replyTo: {
        include: {
          sender: { select: { username: true } }
        }
      }
    },
  });

  return NextResponse.json({ messages });
}
