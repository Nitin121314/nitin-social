"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { X, Search, Bell, BellOff, Ban, Flag, Trash2 } from "lucide-react";
import Link from "next/link";
import Image from "next/image";

interface ConversationInfoPanelProps {
  otherMember: any;
  messages: any[];
  onClose: () => void;
  onSearch: () => void;
}

export default function ConversationInfoPanel({ otherMember, messages, onClose, onSearch }: ConversationInfoPanelProps) {
  // Extract all media from messages
  const mediaMessages = messages.filter(m => m.mediaUrl);

  return (
    <div className="absolute inset-y-0 right-0 w-full md:w-[350px] bg-zinc-950 border-l border-white/10 z-30 flex flex-col shadow-2xl">
      
      {/* Header */}
      <div className="h-[68px] shrink-0 border-b border-white/10 flex items-center px-4 justify-between">
        <h2 className="text-[16px] font-bold text-white">Details</h2>
        <Button variant="ghost" size="icon" className="text-white hover:bg-white/10 -mr-2" onClick={onClose}>
          <X className="w-6 h-6" />
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto overflow-x-hidden p-6 space-y-8 no-scrollbar">
        
        {/* Profile Info */}
        <div className="flex flex-col items-center text-center">
          <Avatar className="h-24 w-24 border-2 border-white/10 mb-4">
            <AvatarImage src={otherMember?.image ?? ""} className="object-cover" />
            <AvatarFallback className="bg-zinc-800 text-2xl font-bold">{otherMember?.username?.[0]?.toUpperCase()}</AvatarFallback>
          </Avatar>
          <h3 className="text-lg font-bold text-white leading-tight">{otherMember?.name ?? otherMember?.username}</h3>
          <p className="text-sm text-white/50 mb-4">@{otherMember?.username}</p>
          <Link href={`/${otherMember?.username}`}>
            <Button variant="secondary" className="rounded-xl font-bold bg-white/10 text-white hover:bg-white/20 px-6">
              View Profile
            </Button>
          </Link>
        </div>

        {/* Actions */}
        <div className="grid grid-cols-3 gap-2 border-t border-b border-white/10 py-6">
          <div onClick={onSearch} className="flex flex-col items-center gap-2 cursor-pointer opacity-70 hover:opacity-100 transition-opacity">
            <div className="h-12 w-12 rounded-full bg-white/5 flex items-center justify-center">
              <Search className="w-5 h-5 text-white" />
            </div>
            <span className="text-[11px] text-white font-medium">Search</span>
          </div>
          <div className="flex flex-col items-center gap-2 cursor-pointer opacity-70 hover:opacity-100 transition-opacity">
            <div className="h-12 w-12 rounded-full bg-white/5 flex items-center justify-center">
              <Bell className="w-5 h-5 text-white" />
            </div>
            <span className="text-[11px] text-white font-medium">Mute</span>
          </div>
          <div className="flex flex-col items-center gap-2 cursor-pointer opacity-70 hover:opacity-100 transition-opacity">
            <div className="h-12 w-12 rounded-full bg-white/5 flex items-center justify-center text-red-500">
              <Ban className="w-5 h-5" />
            </div>
            <span className="text-[11px] text-red-500 font-medium">Block</span>
          </div>
        </div>

        {/* Media Gallery */}
        <div>
          <h4 className="text-[14px] font-bold text-white mb-4">Shared Media</h4>
          {mediaMessages.length === 0 ? (
            <p className="text-sm text-white/40 text-center py-4 bg-white/5 rounded-xl">No media shared yet</p>
          ) : (
            <div className="grid grid-cols-3 gap-1">
              {mediaMessages.map(m => (
                <div key={m.id} className="aspect-square relative bg-zinc-900 overflow-hidden cursor-pointer">
                  {m.mediaType === "image" ? (
                    <Image src={m.mediaUrl} alt="Shared" fill className="object-cover hover:opacity-80 transition-opacity" unoptimized />
                  ) : m.mediaType === "video" ? (
                    <video src={m.mediaUrl} className="w-full h-full object-cover opacity-80" />
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Danger Zone */}
        <div className="space-y-2 pt-4">
          <Button variant="ghost" className="w-full justify-start text-red-500 hover:text-red-400 hover:bg-red-500/10 rounded-xl">
            <Flag className="w-5 h-5 mr-3" />
            Report
          </Button>
          <Button variant="ghost" className="w-full justify-start text-red-500 hover:text-red-400 hover:bg-red-500/10 rounded-xl">
            <Trash2 className="w-5 h-5 mr-3" />
            Delete Chat
          </Button>
        </div>

      </div>
    </div>
  );
}
