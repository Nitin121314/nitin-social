"use server";

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getPersonalizedFeedPosts } from "@/server/queries/feed";

export async function fetchFeedPosts(cursor?: string) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    throw new Error("Unauthorized");
  }

  const posts = await getPersonalizedFeedPosts(session.user.id, 20, cursor);
  
  return {
    posts,
    nextCursor: posts.length === 20 ? posts[posts.length - 1].id : undefined
  };
}
