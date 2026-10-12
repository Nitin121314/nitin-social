import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { ReelViewer } from "@/components/reels/ReelViewer";
import { getReels } from "@/server/queries/reels";

export default async function ReelsPage() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    redirect("/login");
  }

  // Fetch initial batch of reels
  const reels = await getReels(session.user.id, 0, 5);

  return (
    <div className="fixed inset-0 bg-black z-0 md:pl-[80px] lg:pl-[244px]">
      <ReelViewer initialReels={reels} currentUserId={session.user.id} />
    </div>
  );
}
