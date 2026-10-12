import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { redirect } from "next/navigation";
import { SavedTabContent } from "@/components/profile/SavedTabContent";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Saved | Nitin Social",
};

export default async function SavedPage() {
  const session = await getServerSession(authOptions);
  
  if (!session?.user?.id) {
    redirect("/login");
  }

  // Fetch saved posts
  const savedPosts = await db.savedPost.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    include: {
      post: {
        select: {
          id: true,
          caption: true,
          media: {
            select: {
              url: true,
              type: true,
            },
            orderBy: { order: "asc" }
          }
        }
      }
    }
  });

  // Fetch saved reels
  const savedReels = await db.reelSave.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    include: {
      reel: {
        select: {
          id: true,
          videoUrl: true,
          _count: {
            select: { likes: true, comments: true }
          }
        }
      }
    }
  });

  return (
    <div className="mx-auto max-w-4xl py-6 md:py-10 pb-32 px-4 sm:px-6">
      <div className="mb-8">
        <h1 className="text-2xl md:text-3xl font-bold text-white">Saved</h1>
        <p className="text-white/60 mt-2">Only you can see what you've saved.</p>
      </div>
      
      <SavedTabContent 
        savedPosts={savedPosts as any} 
        savedReels={savedReels as any} 
      />
    </div>
  );
}
