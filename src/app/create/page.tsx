import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { CreatePostPageClient } from "@/components/feed/composer/CreatePostPageClient";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Create Post • Nitin Social",
  description: "Create and share photos, videos, or thoughts on Nitin Social.",
};

export default async function CreatePage() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    redirect("/login");
  }

  return <CreatePostPageClient />;
}
