"use server";

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getPersonalizedFeedPosts, type FeedFilterType } from "@/server/queries/feed";

export type { FeedFilterType };

export async function fetchFeedPosts(cursor?: string, feedType: FeedFilterType = "all") {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    throw new Error("Unauthorized");
  }

  const validTypes: FeedFilterType[] = ["all", "follow", "following"];
  const safeFeedType = validTypes.includes(feedType) ? feedType : "all";

  const posts = await getPersonalizedFeedPosts(session.user.id, 20, cursor, safeFeedType);
  
  return {
    posts,
    nextCursor: posts.length === 20 ? posts[posts.length - 1].id : undefined
  };
}
