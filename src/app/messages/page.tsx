import { getUserConversations } from "@/server/queries/messages";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import ConversationsSidebar from "@/components/messages/ConversationsSidebar";
import { MessageCircle } from "lucide-react";

export const metadata = {
  title: "Messages",
};

export default async function InboxPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login");

  let conversations = [];
  try {
    const rawConversations = await getUserConversations(session.user.id);
    conversations = JSON.parse(JSON.stringify(rawConversations));
  } catch (err: any) {
    return <div className="text-white p-10">Error fetching conversations: {err.message}</div>;
  }

  return (
    <div className="flex w-full h-[calc(100dvh-4rem)] md:h-[100dvh] relative bg-black overflow-hidden">
        
        {/* Conversations Panel (Left Sidebar) */}
        <div className="flex flex-col w-full md:w-[320px] lg:w-[350px] shrink-0 border-r border-white/10 bg-zinc-950 h-full">
          <ConversationsSidebar 
            initialConversations={conversations} 
            currentUserId={session.user.id} 
          />
        </div>

        {/* Main Chat Area Placeholder */}
        <div className="hidden md:flex flex-col flex-1 h-full max-w-none items-center justify-center bg-black">
          <div className="text-center max-w-md px-4">
            <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full border border-white/10 bg-white/5 mb-6">
              <MessageCircle className="h-12 w-12 text-white/40" />
            </div>
            <h2 className="text-2xl font-bold text-white mb-2">Your Messages</h2>
            <p className="text-white/50 text-sm">Send private photos and messages to a friend or group.</p>
          </div>
        </div>
      </div>
  );
}
