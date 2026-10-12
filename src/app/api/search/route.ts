import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { searchUsers, searchHashtags } from "@/server/queries/search";

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim();

    if (!q || q.length < 1) {
      return NextResponse.json({ success: true, data: { users: [], hashtags: [] } });
    }

    const [users, hashtags] = await Promise.all([
      searchUsers(q, session.user.id),
      searchHashtags(q)
    ]);

    return NextResponse.json({ success: true, data: { users, hashtags } });
  } catch (error) {
    console.error("[GET /api/search]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
