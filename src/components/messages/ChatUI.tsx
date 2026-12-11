"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { sendMessageAction } from "@/app/actions/messages";
import { toast } from "sonner";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

import ChatHeader from "./ChatHeader";
import MessageComposer from "./MessageComposer";
import MessageBubble, { BubbleMessage, parseCallEvent } from "./MessageBubble";
import ConversationInfoPanel from "./ConversationInfoPanel";
import MediaViewer from "./MediaViewer";
import CallUI, { CallRecord, CallUser } from "./CallUI";
import ConversationsSidebar from "./ConversationsSidebar";

interface ChatMember {
  userId: string;
  lastReadAt?: string | Date | null;
  user?: CallUser | null;
}

interface ChatMessage extends BubbleMessage {
  id: string;
  senderId: string;
  content?: string | null;
  mediaUrl?: string | null;
  mediaType?: string | null;
  createdAt: string | Date;
}

interface InitialConversation {
  id: string;
  members: ChatMember[];
  messages?: ChatMessage[];
}

interface ConversationSummary {
  id: string;
  otherUser?: CallUser | null;
  [key: string]: unknown;
}

interface ChatUIProps {
  initialConversation: InitialConversation;
  currentUserId: string;
  initialConversations?: ConversationSummary[];
}

export default function ChatUI({ initialConversation, currentUserId, initialConversations = [] }: ChatUIProps) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialConversation.messages || []);

  const bottomRef = useRef<HTMLDivElement>(null);

  const otherMemberEntry = initialConversation.members.find((m) => m.userId !== currentUserId);
  const otherMember = otherMemberEntry?.user ?? null;
  const otherMemberId = otherMember?.id;
  const otherMemberLastReadAt = otherMemberEntry?.lastReadAt ?? undefined;

  const [showInfo, setShowInfo] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [viewingMedia, setViewingMedia] = useState<{ url: string; type: "image" | "video" } | null>(null);

  // Call State
  const [activeCall, setActiveCall] = useState<CallRecord | null>(null);

  const displayedMessages = searchQuery
    ? messages.filter((m) => {
        if (m.mediaType === "call_event") {
          const event = parseCallEvent(m.content);
          if (!event) return false;
          const label = [
            event.callType === "VIDEO" ? "video call" : "audio call",
            event.outcome.toLowerCase(),
            event.callerId === currentUserId ? "outgoing" : "incoming",
          ].join(" ");
          return label.includes(searchQuery.toLowerCase());
        }
        return m.content?.toLowerCase().includes(searchQuery.toLowerCase());
      })
    : messages;

  // Realtime polling
  const fetchNewMessages = useCallback(async () => {
    try {
      const lastMsg = messages[messages.length - 1];
      const afterParam = lastMsg ? `?after=${new Date(lastMsg.createdAt).toISOString()}` : "";
      const res = await fetch(`/api/messages/${initialConversation.id}${afterParam}`);
      if (!res.ok) return;
      const data = (await res.json()) as { messages?: ChatMessage[] };

      if (data?.messages && data.messages.length > 0) {
        const incomingMessages = data.messages;
        setMessages((prev) => {
          const existingIds = new Set(prev.map((m) => m.id));
          const newMsgs = incomingMessages.filter((m) => !existingIds.has(m.id));
          if (newMsgs.length > 0) {
            return [...prev, ...newMsgs];
          }
          return prev;
        });
      }
    } catch (error) {
      console.error(error);
    }
  }, [messages, initialConversation.id]);

  // Check for incoming calls
  const fetchIncomingCall = useCallback(async () => {
    if (activeCall || !otherMemberId) return; // Don't check if already in a call or missing recipient
    try {
      const res = await fetch(`/api/calls`);
      if (res.ok) {
        const data = (await res.json()) as { call?: CallRecord | null };
        if (
          data.call &&
          data.call.status === "RINGING" &&
          data.call.callerId === otherMemberId &&
          data.call.receiverId === currentUserId
        ) {
          setActiveCall(data.call);
        }
      }
    } catch {
      // Ignore transient polling errors
    }
  }, [activeCall, otherMemberId, currentUserId]);

  const fetchNewMessagesRef = useRef(fetchNewMessages);

  useEffect(() => {
    fetchNewMessagesRef.current = fetchNewMessages;
  }, [fetchNewMessages]);

  useEffect(() => {
    const messageInterval = setInterval(fetchNewMessages, 3000);
    return () => clearInterval(messageInterval);
  }, [fetchNewMessages]);

  useEffect(() => {
    const callInterval = setInterval(fetchIncomingCall, 3000);
    return () => clearInterval(callInterval);
  }, [fetchIncomingCall]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async (
    content: string | null,
    mediaUrl?: string | null,
    mediaType?: string | null,
    replyToId?: string | null
  ) => {
    const newMsg = (await sendMessageAction(
      initialConversation.id,
      content,
      mediaUrl,
      mediaType,
      replyToId
    )) as ChatMessage;
    setMessages((prev) => {
      if (!prev.find((m) => m.id === newMsg.id)) {
        return [...prev, newMsg];
      }
      return prev;
    });
    fetchNewMessages();
  };

  const startCall = async (type: "AUDIO" | "VIDEO") => {
    if (!otherMemberId) {
      toast.error("Recipient unavailable");
      return;
    }
    try {
      const res = await fetch(`/api/calls`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receiverId: otherMemberId, type }),
      });
      if (!res.ok) throw new Error("Failed to initiate call");
      const data = (await res.json()) as { call: CallRecord };
      setActiveCall(data.call);
    } catch {
      toast.error("Could not start call");
    }
  };

  const handleEndCall = useCallback(() => {
    setActiveCall(null);
    void fetchNewMessagesRef.current();
  }, []);

  return (
    <div className="flex w-full h-[calc(100dvh-4rem)] md:h-[100dvh] relative bg-black overflow-hidden">

      {/* Conversations Panel (Left Sidebar) */}
      <div className="hidden md:block h-full">
        <ConversationsSidebar
          initialConversations={initialConversations}
          currentUserId={currentUserId}
          activeConversationId={initialConversation.id}
        />
      </div>

      {/* Main Chat Area */}
      <div className={`flex flex-col flex-1 h-full max-w-none transition-all duration-300 ${showInfo ? 'mr-0 lg:mr-[350px]' : ''}`}>
        <ChatHeader
          otherMember={otherMember}
          otherMemberLastReadAt={otherMemberLastReadAt}
          onAudioCall={() => startCall("AUDIO")}
          onVideoCall={() => startCall("VIDEO")}
          onInfoClick={() => setShowInfo(!showInfo)}
        />

        {showSearch && (
          <div className="p-3 border-b border-white/10 glass-panel shrink-0 flex items-center gap-2">
            <input
              type="text"
              placeholder="Search in conversation..."
              className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-2 text-sm text-white focus:outline-none placeholder:text-white/40"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              autoFocus
            />
            <Button variant="ghost" size="sm" onClick={() => { setShowSearch(false); setSearchQuery(""); }} className="text-white hover:bg-white/10">
              Cancel
            </Button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          {displayedMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center opacity-50">
              <MessageCircle className="w-12 h-12 mb-4 text-white" />
              <p className="text-white">{searchQuery ? "No matching messages" : "Start the conversation"}</p>
            </div>
          ) : (
            displayedMessages.map((msg, index) => {
              const isMe = msg.senderId === currentUserId;
              const isRead = otherMemberLastReadAt ? new Date(msg.createdAt) <= new Date(otherMemberLastReadAt) : false;
              const showReadStatus = isMe && index === displayedMessages.length - 1;

              return (
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  currentUserId={currentUserId}
                  isMe={isMe}
                  isRead={isRead}
                  showReadStatus={showReadStatus}
                  onReply={setReplyingTo}
                  onMediaClick={(url, type) => setViewingMedia({ url, type })}
                />
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        <MessageComposer
          onSend={handleSend}
          replyingTo={replyingTo}
          onCancelReply={() => setReplyingTo(null)}
        />
      </div>

      {/* Info Panel (Slide-in) */}
      {showInfo && (
        <ConversationInfoPanel
          otherMember={otherMember}
          messages={messages}
          onClose={() => setShowInfo(false)}
          onSearch={() => { setShowInfo(false); setShowSearch(true); }}
        />
      )}

      {/* Media Viewer Lightbox */}
      {viewingMedia && (
        <MediaViewer
          url={viewingMedia.url}
          type={viewingMedia.type}
          onClose={() => setViewingMedia(null)}
        />
      )}

      {/* Active Call UI */}
      {activeCall && (
        <CallUI
          key={activeCall.id}
          currentUserId={currentUserId}
          recipient={otherMember}
          call={activeCall}
          onEndCall={handleEndCall}
        />
      )}
    </div>
  );
}
