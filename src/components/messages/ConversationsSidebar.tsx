"use client";

import { useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { VerificationBadge } from "@/components/ui/VerificationBadge";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { formatDistanceToNowStrict } from "date-fns";
import { parseCallEvent } from "./MessageBubble";

interface SidebarUser {
  id: string;
  username?: string | null;
  name?: string | null;
  image?: string | null;
  profile?: {
    isVerified?: boolean | null;
    verificationTier?: string | null;
  } | null;
}

interface SidebarLastMessage {
  id?: string;
  senderId: string;
  content?: string | null;
  mediaType?: string | null;
  createdAt: string | Date;
}

interface SidebarConversation {
  id: string;
  otherUser?: SidebarUser | null;
  otherMemberLastReadAt?: string | Date | null;
  lastMessage?: SidebarLastMessage | null;
  unreadCount?: number;
  [key: string]: unknown;
}

interface ConversationsSidebarProps {
  initialConversations: SidebarConversation[];
  currentUserId: string;
  activeConversationId?: string;
}

function formatCallSidebarPreview(rawContent: unknown): string {
  const event = parseCallEvent(rawContent);
  if (!event) return "Call";

  switch (event.outcome) {
    case "MISSED":
      return event.callType === "VIDEO" ? "Missed video call" : "Missed audio call";
    case "DECLINED":
      return "Call declined";
    case "CANCELLED":
      return "Call cancelled";
    case "FAILED":
      return "Call failed";
    case "ANSWERED":
      return event.callType === "VIDEO" ? "Video call" : "Audio call";
  }
}

export default function ConversationsSidebar({
  initialConversations,
  currentUserId,
  activeConversationId,
}: ConversationsSidebarProps) {
  const [searchQuery, setSearchQuery] = useState("");

  const filtered = (Array.isArray(initialConversations) ? initialConversations : []).filter((c) => {
    if (!searchQuery) return true;
    const u = c.otherUser;
    return (
      u?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u?.username?.toLowerCase().includes(searchQuery.toLowerCase())
    );
  });

  return (
    <div className="flex flex-col w-full md:w-[320px] lg:w-[350px] shrink-0 border-r border-white/10 bg-zinc-950 h-full">
      <div className="p-4 border-b border-white/10 shrink-0">
        <h2 className="text-xl font-bold text-white mb-4">Messages</h2>
        <div className="relative">
          <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search conversations..."
            className="w-full bg-zinc-900 border border-white/10 rounded-xl pl-9 pr-4 py-2 text-sm text-white focus:outline-none placeholder:text-white/40 focus:border-white/20 transition-colors"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-zinc-800 scrollbar-track-transparent flex flex-col p-2 gap-1">
        {filtered.map((conv) => {
          const user = conv.otherUser;
          if (!user) return null;

          const isUnread = (conv.unreadCount ?? 0) > 0;
          const isOnline =
            conv.otherMemberLastReadAt &&
            new Date().getTime() - new Date(conv.otherMemberLastReadAt).getTime() < 5 * 60 * 1000;
          const isSelected = activeConversationId === conv.id;

          return (
            <Link
              href={`/messages/${conv.id}`}
              key={conv.id}
              className={`flex items-center gap-3 p-3 rounded-xl transition-colors relative group ${isSelected ? "bg-white/10" : "hover:bg-white/5"}`}
            >
              <div className="relative shrink-0">
                <Avatar className="h-12 w-12 border border-white/10">
                  <AvatarImage src={user.image ?? ""} alt={user.username ?? ""} className="object-cover" />
                  <AvatarFallback className="bg-zinc-800 text-white font-bold">
                    {user.username?.[0]?.toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                {isOnline && (
                  <div className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-green-500 rounded-full border-2 border-zinc-950" />
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1 mb-0.5">
                  <div className="flex items-center gap-1 min-w-0">
                    <span className={`font-semibold text-sm truncate ${isUnread || isSelected ? "text-white" : "text-white/90"}`}>
                      {user.name ?? user.username}
                    </span>
                    <VerificationBadge
                      isVerified={user.profile?.isVerified}
                      verificationTier={user.profile?.verificationTier}
                      size="xs"
                    />
                  </div>
                  {conv.lastMessage && (
                    <span className="text-[11px] text-white/40 shrink-0">
                      {formatDistanceToNowStrict(new Date(conv.lastMessage.createdAt))}
                    </span>
                  )}
                </div>

                {conv.lastMessage && (
                  <div className="flex items-center gap-2">
                    <p className={`text-xs truncate ${isUnread ? "text-white font-medium" : "text-white/50"}`}>
                      {conv.lastMessage.mediaType === "call_event" ? (
                        formatCallSidebarPreview(conv.lastMessage.content)
                      ) : (
                        <>
                          {conv.lastMessage.senderId === currentUserId ? "You: " : ""}
                          {conv.lastMessage.content ?? "Media"}
                        </>
                      )}
                    </p>
                  </div>
                )}
              </div>

              {isUnread && !isSelected && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2 h-2.5 w-2.5 bg-blue-500 rounded-full shadow-[0_0_8px_rgba(59,130,246,0.8)]" />
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

