import { db } from "@/server/db/prisma";
import { PostCard } from "@/components/feed/PostCard";
import { StoryTray } from "@/components/feed/StoryTray";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getPersonalizedFeedPosts } from "@/server/queries/feed";
import { getPersonalizedStories } from "@/server/queries/stories";

import { InfiniteFeed } from "@/components/feed/InfiniteFeed";

export default async function FeedPage() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    redirect("/login");
  }

  // Fetch secure personalized stories
  const userStories = await getPersonalizedStories(session.user.id);

  // Fetch secure personalized posts (first page)
  const formattedPosts = await getPersonalizedFeedPosts(session.user.id, 20);
  const initialNextCursor = formattedPosts.length === 20 ? formattedPosts[formattedPosts.length - 1].id : undefined;

  return (
    <div className="mx-auto max-w-xl py-4 md:py-8 pb-32">
      <StoryTray userStories={userStories} currentUserId={session.user.id} />
      
      <InfiniteFeed 
        initialPosts={formattedPosts} 
        currentUserId={session.user.id} 
        initialNextCursor={initialNextCursor} 
      />
    </div>
  );
}
