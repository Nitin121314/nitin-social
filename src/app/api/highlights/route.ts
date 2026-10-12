import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { z } from "zod";
import { revalidatePath } from "next/cache";

const createHighlightSchema = z.object({
  title: z.string().min(1).max(50),
  coverUrl: z.string().url().optional(),
  items: z.array(z.object({
    type: z.enum(["STORY", "POST", "REEL"]),
    id: z.string()
  })).min(1)
});

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const result = createHighlightSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error.issues[0].message },
        { status: 400 }
      );
    }

    const { title, coverUrl, items } = result.data;
    const userId = session.user.id;

    // Verify all items belong to user
    const storyIds = items.filter(i => i.type === "STORY").map(i => i.id);
    const postIds = items.filter(i => i.type === "POST").map(i => i.id);
    const reelIds = items.filter(i => i.type === "REEL").map(i => i.id);

    const [stories, posts, reels] = await Promise.all([
      storyIds.length > 0 ? db.story.findMany({ where: { id: { in: storyIds }, userId } }) : Promise.resolve([]),
      postIds.length > 0 ? db.post.findMany({ where: { id: { in: postIds }, userId }, include: { media: true } }) : Promise.resolve([]),
      reelIds.length > 0 ? db.reel.findMany({ where: { id: { in: reelIds }, userId } }) : Promise.resolve([])
    ]);

    if (stories.length !== storyIds.length || posts.length !== postIds.length || reels.length !== reelIds.length) {
      return NextResponse.json({ success: false, error: "Invalid content selected" }, { status: 403 });
    }

    let finalCoverUrl = coverUrl;
    if (!finalCoverUrl) {
      const firstItem = items[0];
      if (firstItem.type === "STORY") {
        finalCoverUrl = stories.find(s => s.id === firstItem.id)?.mediaUrl;
      } else if (firstItem.type === "POST") {
        finalCoverUrl = posts.find(p => p.id === firstItem.id)?.media[0]?.url;
      } else if (firstItem.type === "REEL") {
        const reel = reels.find(r => r.id === firstItem.id);
        finalCoverUrl = reel?.thumbnailUrl || reel?.videoUrl;
      }
    }

    const highlight = await db.highlight.create({
      data: {
        userId,
        title,
        coverUrl: finalCoverUrl || "",
        stories: {
          create: items.map((item, index) => ({
            order: index,
            storyId: item.type === "STORY" ? item.id : undefined,
            postId: item.type === "POST" ? item.id : undefined,
            reelId: item.type === "REEL" ? item.id : undefined,
          }))
        }
      }
    });

    try {
      if (session.user.username) {
        revalidatePath(`/${session.user.username}`);
      }
    } catch (e) {
      // Ignore if revalidatePath fails or user username is not found easily
    }

    return NextResponse.json({ success: true, data: highlight });
  } catch (error) {
    console.error("[POST /api/highlights]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
