"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { sendMessageAction } from "@/app/actions/messages";
import { toast } from "sonner";
import { MessageCircle, Search, BadgeCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { formatDistanceToNowStrict } from "date-fns";

import ChatHeader from "./ChatHeader";
import MessageComposer from "./MessageComposer";
import MessageBubble from "./MessageBubble";
import ConversationInfoPanel from "./ConversationInfoPanel";
import MediaViewer from "./MediaViewer";
import CallUI from "./CallUI";
import ConversationsSidebar from "./ConversationsSidebar";

interface ChatUIProps {
  initialConversation: any;
  currentUserId: string;
  initialConversations?: any[];
}

export default function ChatUI({ initialConversation, currentUserId, initialConversations = [] }: ChatUIProps) {
  const router = useRouter();
  const [messages, setMessages] = useState<any[]>(initialConversation.messages || []);
  const [convSearchQuery, setConvSearchQuery] = useState("");
  
  const bottomRef = useRef<HTMLDivElement>(null);
  
  const otherMember = initialConversation.members.find((m: any) => m.userId !== currentUserId)?.user;
  const otherMemberLastReadAt = initialConversation.members.find((m: any) => m.userId !== currentUserId)?.lastReadAt;

  const [showInfo, setShowInfo] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [replyingTo, setReplyingTo] = useState<any | null>(null);
  const [viewingMedia, setViewingMedia] = useState<{url: string, type: "image" | "video"} | null>(null);
  
  // Call State
  const [activeCall, setActiveCall] = useState<any | null>(null);

  const displayedMessages = searchQuery 
    ? messages.filter(m => m.content?.toLowerCase().includes(searchQuery.toLowerCase()))
    : messages;

  // Realtime polling
  const fetchNewMessages = useCallback(async () => {
    try {
      const lastMsg = messages[messages.length - 1];
      const afterParam = lastMsg ? `?after=${new Date(lastMsg.createdAt).toISOString()}` : "";
      const res = await fetch(`/api/messages/${initialConversation.id}${afterParam}`);
      if (!res.ok) return;
      const data = await res.json();
      
      if (data?.messages && data.messages.length > 0) {
        setMessages(prev => {
          const existingIds = new Set(prev.map(m => m.id));
          const newMsgs = data.messages.filter((m: any) => !existingIds.has(m.id));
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
    if (activeCall) return; // Don't check if already in a call
    try {
      const res = await fetch(`/api/calls`);
      if (res.ok) {
        const data = await res.json();
        if (data.call && data.call.status === "RINGING" && data.call.callerId === otherMember.id) {
          setActiveCall(data.call);
        }
      }
    } catch (e) {}
  }, [activeCall, otherMember?.id]);

  useEffect(() => {
    const messageInterval = setInterval(fetchNewMessages, 3000);
    const callInterval = setInterval(fetchIncomingCall, 3000);
    return () => {
      clearInterval(messageInterval);
      clearInterval(callInterval);
    };
  }, [fetchNewMessages, fetchIncomingCall]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async (content: string | null, mediaUrl?: string | null, mediaType?: string | null, replyToId?: string | null) => {
    const newMsg = await sendMessageAction(initialConversation.id, content, mediaUrl, mediaType, replyToId);
    setMessages(prev => {
      if (!prev.find(m => m.id === newMsg.id)) {
        return [...prev, newMsg];
      }
      return prev;
    });
    fetchNewMessages();
  };

  const startCall = async (type: "AUDIO" | "VIDEO") => {
    try {
      const res = await fetch(`/api/calls`, {
        method: "POST",
        body: JSON.stringify({ receiverId: otherMember.id, type })
      });
      if (!res.ok) throw new Error("Failed to initiate call");
      const data = await res.json();
      setActiveCall(data.call);
    } catch (e) {
      toast.error("Could not start call");
    }
  };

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
              onChange={e => setSearchQuery(e.target.value)}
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
          currentUserId={currentUserId}
          recipient={otherMember}
          call={activeCall}
          onEndCall={() => setActiveCall(null)}
        />
      )}
    </div>
  );
}
