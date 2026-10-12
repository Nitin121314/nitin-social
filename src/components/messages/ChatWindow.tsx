"use client";

import { useState, useEffect, useRef } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Send, Image as ImageIcon, Info, Phone, Video } from "lucide-react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";

interface Message {
  id: string;
  content: string | null;
  createdAt: Date | string;
  senderId: string;
  sender: {
    id: string;
    username: string | null;
    image: string | null;
  };
}

interface ChatWindowProps {
  conversationId: string;
  currentUserId: string;
  otherUser: { id: string; username: string; name: string | null; image: string | null };
  initialMessages: Message[];
}

export function ChatWindow({ conversationId, currentUserId, otherUser, initialMessages }: ChatWindowProps) {
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [inputValue, setInputValue] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Polling for new messages (Simulating Real-Time)
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/messages/${conversationId}`);
        const data = await res.json();
        if (data.success && data.data.length > messages.length) {
          setMessages(data.data);
        }
      } catch (err) {
        console.error(err);
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [conversationId, messages.length]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim()) return;

    const content = inputValue;
    setInputValue(""); // Optimistic clear

    try {
      const res = await fetch(`/api/messages/${conversationId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      const data = await res.json();
      if (data.success) {
        setMessages((prev) => [...prev, data.data]);
      }
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full relative z-10 bg-transparent">
      {/* Header */}
      <div className="h-20 border-b border-white/10 flex items-center justify-between px-6 bg-gradient-to-b from-black/40 to-transparent backdrop-blur-md">
        <Link href={`/${otherUser.username}`} className="flex items-center gap-4 group">
          <Avatar className="h-12 w-12 border border-white/10 group-hover:border-white/30 transition-colors shadow-md">
            <AvatarImage src={otherUser.image || ""} />
            <AvatarFallback className="bg-zinc-800 text-white">{otherUser.username?.[0]?.toUpperCase()}</AvatarFallback>
          </Avatar>
          <span className="font-semibold text-lg text-white group-hover:text-blue-400 transition-colors">{otherUser.name || otherUser.username}</span>
        </Link>
        <div className="flex items-center gap-6">
          <Phone className="h-6 w-6 cursor-pointer text-white/70 hover:text-white transition-colors" />
          <Video className="h-6 w-6 cursor-pointer text-white/70 hover:text-white transition-colors" />
          <Info className="h-6 w-6 cursor-pointer text-white/70 hover:text-white transition-colors" />
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-6 no-scrollbar relative">
        <div className="flex flex-col items-center py-12">
          <div className="relative mb-6">
            <div className="absolute -inset-2 bg-gradient-to-r from-blue-500 to-purple-600 rounded-full blur-md opacity-30"></div>
            <Avatar className="h-28 w-28 border-2 border-white/10 relative z-10 shadow-xl">
              <AvatarImage src={otherUser.image || ""} />
              <AvatarFallback className="text-4xl bg-zinc-800 text-white">{otherUser.username?.[0]?.toUpperCase()}</AvatarFallback>
            </Avatar>
          </div>
          <h2 className="text-2xl font-bold text-white mb-2">{otherUser.name || otherUser.username}</h2>
          <p className="text-white/50 mb-6 font-medium">{otherUser.username} • Nitin</p>
          <Button className="bg-white/10 hover:bg-white/20 text-white border border-white/10 backdrop-blur-sm rounded-full px-6 shadow-3d">
            View Profile
          </Button>
        </div>

        <AnimatePresence initial={false}>
          {messages.map((msg) => {
            const isMe = msg.senderId === currentUserId;
            return (
              <motion.div 
                key={msg.id} 
                initial={{ opacity: 0, y: 15, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: "spring", stiffness: 400, damping: 25 }}
                className={`flex ${isMe ? "justify-end" : "justify-start"}`}
              >
                {!isMe && (
                  <Avatar className="h-8 w-8 mr-3 self-end mb-1 border border-white/10 shadow-sm">
                    <AvatarImage src={msg.sender.image || ""} />
                    <AvatarFallback className="bg-zinc-800 text-white text-xs">{msg.sender.username?.[0]?.toUpperCase()}</AvatarFallback>
                  </Avatar>
                )}
                <div 
                  className={`max-w-[75%] px-5 py-3 shadow-md backdrop-blur-sm ${
                    isMe 
                      ? "bg-gradient-to-br from-blue-500 to-purple-600 text-white rounded-2xl rounded-br-sm border border-white/10" 
                      : "bg-white/10 text-white rounded-2xl rounded-bl-sm border border-white/10"
                  }`}
                >
                  <p className="leading-relaxed">{msg.content}</p>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
        <div ref={messagesEndRef} className="h-2" />
      </div>

      {/* Input Area */}
      <div className="p-4 bg-gradient-to-t from-black/40 to-transparent backdrop-blur-md">
        <form onSubmit={handleSendMessage} className="flex items-center gap-3 glass-panel rounded-full pl-5 pr-2 py-2 border border-white/10 shadow-3d focus-within:border-white/30 transition-all">
          <ImageIcon className="h-6 w-6 text-white/50 hover:text-white cursor-pointer transition-colors" />
          <Input 
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Message..." 
            className="flex-1 bg-transparent border-none shadow-none focus-visible:ring-0 text-white placeholder-white/50 text-base"
          />
          <motion.div whileTap={{ scale: 0.9 }}>
            <Button 
              type="submit" 
              variant="ghost" 
              size="icon" 
              disabled={!inputValue.trim()} 
              className={`rounded-full h-10 w-10 transition-colors ${inputValue.trim() ? "bg-blue-500 text-white hover:bg-blue-600" : "text-white/30 hover:bg-transparent"}`}
            >
              <Send className="h-5 w-5" />
            </Button>
          </motion.div>
        </form>
      </div>
    </div>
  );
}
