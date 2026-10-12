import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { redirect } from "next/navigation";
import { ActivityClientUI, ActivityItem } from "@/components/activity/ActivityClientUI";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Your Activity | Nitin Social",
};

export default async function YourActivityPage() {
  const session = await getServerSession(authOptions);
  
  if (!session?.user?.id) {
    redirect("/login");
  }

  const userId = session.user.id;

  // 1. Fetch Post Likes
  const postLikes = await db.postLike.findMany({
    where: { userId },
    include: {
      post: {
        select: {
          id: true,
          media: { select: { url: true, type: true }, orderBy: { order: "asc" }, take: 1 }
        }
      }
    }
  });

  // 2. Fetch Reel Likes
  const reelLikes = await db.reelLike.findMany({
    where: { userId },
    include: {
      reel: { select: { id: true, videoUrl: true, thumbnailUrl: true } }
    }
  });

  // 3. Fetch Story Likes
  const storyLikes = await db.storyLike.findMany({
    where: { userId },
    include: {
      story: { select: { id: true, mediaUrl: true, type: true } }
    }
  });

  // 4. Fetch Comments (Posts & Reels)
  const comments = await db.comment.findMany({
    where: { userId },
    include: {
      post: {
        select: { id: true, media: { select: { url: true, type: true }, orderBy: { order: "asc" }, take: 1 } }
      },
      reel: {
        select: { id: true, videoUrl: true, thumbnailUrl: true }
      }
    }
  });

  // 5. Fetch Account Creation
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { createdAt: true }
  });

  // Map into unified timeline
  const activities: ActivityItem[] = [];

  postLikes.forEach(like => {
    if (like.post) {
      activities.push({
        id: like.id,
        type: "LIKE_POST",
        createdAt: like.createdAt,
        contentId: like.post.id,
        mediaUrl: like.post.media[0]?.url || null,
        mediaType: like.post.media[0]?.type || null,
      });
    }
  });

  reelLikes.forEach(like => {
    if (like.reel) {
      activities.push({
        id: like.id,
        type: "LIKE_REEL",
        createdAt: like.createdAt,
        contentId: like.reel.id,
        mediaUrl: like.reel.thumbnailUrl || like.reel.videoUrl || null,
        mediaType: "video",
      });
    }
  });

  storyLikes.forEach(like => {
    if (like.story) {
      activities.push({
        id: like.id,
        type: "LIKE_STORY",
        createdAt: like.createdAt,
        contentId: like.story.id,
        mediaUrl: like.story.mediaUrl,
        mediaType: like.story.type,
      });
    }
  });

  comments.forEach(comment => {
    let mediaUrl = null;
    let mediaType = null;
    let contentId = null;

    if (comment.post) {
      contentId = comment.post.id;
      mediaUrl = comment.post.media[0]?.url || null;
      mediaType = comment.post.media[0]?.type || null;
    } else if (comment.reel) {
      contentId = comment.reel.id;
      mediaUrl = comment.reel.thumbnailUrl || comment.reel.videoUrl || null;
      mediaType = "video";
    }

    if (contentId) {
      activities.push({
        id: comment.id,
        type: "COMMENT",
        createdAt: comment.createdAt,
        contentId,
        mediaUrl,
        mediaType,
        text: comment.content,
      });
    }
  });

  if (user) {
    activities.push({
      id: "account_creation",
      type: "ACCOUNT",
      createdAt: user.createdAt,
    });
  }

  // Sort descending by date
  activities.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

  return (
    <div className="mx-auto max-w-4xl py-6 md:py-10 pb-32 px-4 sm:px-6 w-full">
      <div className="mb-8">
        <h1 className="text-2xl md:text-3xl font-bold text-white">Your Activity</h1>
        <p className="text-white/60 mt-2">One place to manage your interactions and account history.</p>
      </div>
      
      <ActivityClientUI initialActivities={activities} />
    </div>
  );
}
