"use server";

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getExplorePosts, getHashtagPosts } from "@/server/queries/explore";

export async function fetchExplorePosts(page: number) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id || "guest"; // allow guest maybe, but let's assume auth is needed

  if (!session?.user?.id) {
    throw new Error("Unauthorized");
  }

  const limit = 21; // 3 columns * 7 rows = 21
  const skip = (page - 1) * limit;

  const posts = await getExplorePosts(session.user.id, skip, limit);
  
  return {
    posts,
    hasMore: posts.length === limit
  };
}

export async function fetchHashtagPostsAction(tag: string, page: number) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    throw new Error("Unauthorized");
  }

  const limit = 21;
  const skip = (page - 1) * limit;

  const posts = await getHashtagPosts(tag, session.user.id, skip, limit);
  
  return {
    posts,
    hasMore: posts.length === limit
  };
}
