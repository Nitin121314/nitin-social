import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { z } from "zod";

const createPostSchema = z.object({
  caption: z.string().max(25000).optional(), // 5000 words * ~5 chars
  mediaUrl: z.string().optional(),
  mediaType: z.enum(["IMAGE", "VIDEO"]).default("IMAGE").optional(),
  mediaItems: z.array(z.object({
    url: z.string(),
    type: z.enum(["IMAGE", "VIDEO"]),
  })).optional(),
  location: z.string().max(100).optional(),
  hideLikeCount: z.boolean().optional().default(false),
  disableComments: z.boolean().optional().default(false),
  audioId: z.string().optional(),
  poll: z.object({
    question: z.string(),
    options: z.array(z.string()),
    expiresInDays: z.number().optional()
  }).optional(),
  collaborators: z.array(z.object({
    userId: z.string(),
    x: z.number().optional(),
    y: z.number().optional()
  })).optional()
});

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ success: false, error: "Invalid request body" }, { status: 400 });
    }

    const result = createPostSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error.issues[0].message },
        { status: 400 }
      );
    }

    const { caption, mediaUrl, mediaType, mediaItems, location, hideLikeCount, disableComments, audioId, poll, collaborators } = result.data;

    // A post can be text only now? Yes, "Text Post" is a requested feature.
    if (!caption && !mediaUrl && (!mediaItems || mediaItems.length === 0)) {
      return NextResponse.json({ success: false, error: "Post must have either media or caption" }, { status: 400 });
    }

    // Check words
    if (caption) {
      const words = caption.trim().split(/\s+/).length;
      if (words > 5000) {
        return NextResponse.json({ success: false, error: "Caption exceeds 5000 words limit." }, { status: 400 });
      }
    }

    // Extract hashtags from caption
    const hashtags = caption 
      ? Array.from(new Set(caption.match(/#[a-zA-Z0-9_]+/g)?.map(tag => tag.slice(1).toLowerCase()) || []))
      : [];

    const finalMediaItems = mediaItems || (mediaUrl ? [{ url: mediaUrl, type: mediaType || "IMAGE" }] : []);

    const post = await db.post.create({
      data: {
        userId: session.user.id,
        caption,
        location,
        hideLikeCount,
        disableComments,
        audioId,
        media: finalMediaItems.length > 0 ? {
          create: finalMediaItems.map((item, index) => ({
            url: item.url,
            type: item.type,
            order: index
          }))
        } : undefined,
        hashtags: hashtags.length > 0 ? {
          create: hashtags.map(tag => ({
            hashtag: {
              connectOrCreate: {
                where: { name: tag },
                create: { name: tag }
              }
            }
          }))
        } : undefined,
        poll: poll ? {
          create: {
            question: poll.question,
            expiresAt: poll.expiresInDays ? new Date(Date.now() + poll.expiresInDays * 24 * 60 * 60 * 1000) : null,
            options: {
              create: poll.options.map(opt => ({ text: opt }))
            }
          }
        } : undefined,
        collaborators: collaborators && collaborators.length > 0 ? {
          create: collaborators.map(c => ({
            userId: c.userId,
            status: "PENDING",
            x: c.x,
            y: c.y
          }))
        } : undefined
      },
      include: {
        media: true,
        user: { select: { id: true, username: true, name: true, image: true } }
      }
    });

    return NextResponse.json({ success: true, data: post });
  } catch (error) {
    console.error("[POST /api/posts]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
