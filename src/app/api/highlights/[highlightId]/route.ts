import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { z } from "zod";
import { revalidatePath } from "next/cache";

// ── GET /api/highlights/[highlightId] ─────────────────────────────────────
// Fetches a single highlight with all its content items.
// Auth required. Private-profile highlights are restricted to owner + followers.
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ highlightId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { highlightId } = await params;

    const highlight = await db.highlight.findUnique({
      where: { id: highlightId },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            image: true,
            profile: { select: { isPrivate: true } },
          },
        },
        stories: {
          orderBy: { order: "asc" },
          include: {
            story: true,
            post: { include: { media: { orderBy: { order: "asc" } } } },
            reel: true,
          },
        },
      },
    });

    if (!highlight) {
      return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
    }

    const isOwner = highlight.userId === session.user.id;

    // Private profile gate — only owner or accepted followers may view
    if (!isOwner && highlight.user.profile?.isPrivate) {
      const follow = await db.follow.findFirst({
        where: {
          followerId:  session.user.id,
          followingId: highlight.userId,
          status:      "ACCEPTED",
        },
      });
      if (!follow) {
        return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      }
    }

    return NextResponse.json({ success: true, data: highlight });
  } catch (error) {
    console.error("[GET /api/highlights/[highlightId]]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}

const updateHighlightSchema = z.object({
  title: z.string().min(1).max(50).optional(),
  coverUrl: z.string().url().optional(),
  items: z.array(z.object({
    type: z.enum(["STORY", "POST", "REEL"]),
    id: z.string()
  })).min(1).optional()
});

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ highlightId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { highlightId } = await params;
    const body = await req.json();
    const result = updateHighlightSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json({ success: false, error: result.error.issues[0].message }, { status: 400 });
    }

    const highlight = await db.highlight.findUnique({
      where: { id: highlightId },
      select: { userId: true }
    });

    if (!highlight) return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
    const userId = session.user.id;
    if (highlight.userId !== userId) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

    const { title, coverUrl, items } = result.data;
    
    // Begin update transaction
    await db.$transaction(async (tx) => {
      const updateData: any = {};
      if (title) updateData.title = title;
      if (coverUrl) updateData.coverUrl = coverUrl;

      if (Object.keys(updateData).length > 0) {
        await tx.highlight.update({
          where: { id: highlightId },
          data: updateData
        });
      }

      // If items provided, rebuild the relations
      if (items) {
        const storyIds = items.filter(i => i.type === "STORY").map(i => i.id);
        const postIds = items.filter(i => i.type === "POST").map(i => i.id);
        const reelIds = items.filter(i => i.type === "REEL").map(i => i.id);

        const [stories, posts, reels] = await Promise.all([
          storyIds.length > 0 ? tx.story.findMany({ where: { id: { in: storyIds }, userId } }) : Promise.resolve([]),
          postIds.length > 0 ? tx.post.findMany({ where: { id: { in: postIds }, userId } }) : Promise.resolve([]),
          reelIds.length > 0 ? tx.reel.findMany({ where: { id: { in: reelIds }, userId } }) : Promise.resolve([])
        ]);
        
        if (stories.length !== storyIds.length || posts.length !== postIds.length || reels.length !== reelIds.length) {
          throw new Error("Invalid content provided");
        }

        // Delete all old links
        await tx.highlightStory.deleteMany({
          where: { highlightId }
        });

        // Insert new ones in correct order
        await tx.highlightStory.createMany({
          data: items.map((item, index) => ({
            highlightId,
            order: index,
            storyId: item.type === "STORY" ? item.id : null,
            postId: item.type === "POST" ? item.id : null,
            reelId: item.type === "REEL" ? item.id : null,
          }))
        });
      }
    });

    try {
      if (session.user.username) {
        revalidatePath(`/${session.user.username}`);
      }
    } catch (e) {
      // Ignore
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[PATCH /api/highlights/[id]]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ highlightId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { highlightId } = await params;

    const highlight = await db.highlight.findUnique({
      where: { id: highlightId },
      select: { userId: true }
    });

    if (!highlight) return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
    if (highlight.userId !== session.user.id) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

    await db.highlight.delete({
      where: { id: highlightId }
    });

    try {
      if (session.user.username) {
        revalidatePath(`/${session.user.username}`);
      }
    } catch (e) {
      // Ignore
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[DELETE /api/highlights/[id]]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
