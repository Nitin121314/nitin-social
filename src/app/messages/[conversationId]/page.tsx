import { getConversation, getUserConversations } from "@/server/queries/messages";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { notFound, redirect } from "next/navigation";
import ChatUI from "@/components/messages/ChatUI";

export const metadata = {
  title: "Chat",
};

export default async function ConversationPage({ params }: { params: Promise<{ conversationId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login");

  const resolvedParams = await params;

  const rawConversation = await getConversation(resolvedParams.conversationId, session.user.id);
  if (!rawConversation) notFound();

  const rawConversations = await getUserConversations(session.user.id);
  
  const conversation = JSON.parse(JSON.stringify(rawConversation));
  const conversations = JSON.parse(JSON.stringify(rawConversations));

  return (
    <ChatUI initialConversation={conversation} currentUserId={session.user.id} initialConversations={conversations} />
  );
}
