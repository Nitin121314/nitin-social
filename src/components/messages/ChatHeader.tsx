"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Phone, Video, Info } from "lucide-react";
import { useRouter } from "next/navigation";
import { formatDistanceToNowStrict } from "date-fns";

interface ChatHeaderProps {
  otherMember: any;
  otherMemberLastReadAt?: string | Date;
  onAudioCall: () => void;
  onVideoCall: () => void;
  onInfoClick: () => void;
}

export default function ChatHeader({ otherMember, otherMemberLastReadAt, onAudioCall, onVideoCall, onInfoClick }: ChatHeaderProps) {
  const router = useRouter();

  // Very naive "online" presence check: if lastReadAt is within 5 minutes
  const isOnline = otherMemberLastReadAt && (new Date().getTime() - new Date(otherMemberLastReadAt).getTime() < 5 * 60 * 1000);

  return (
    <div className="h-[68px] shrink-0 border-b border-white/10 glass-panel flex items-center justify-between px-4 sticky top-0 z-10">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" className="text-white hover:bg-white/10 -ml-2" onClick={() => router.back()}>
          <ArrowLeft className="w-6 h-6" />
        </Button>
        {otherMember && (
          <div className="flex items-center gap-3 cursor-pointer" onClick={onInfoClick}>
            <div className="relative">
              <Avatar className="h-10 w-10 border border-white/10">
                <AvatarImage src={otherMember.image ?? ""} className="object-cover" />
                <AvatarFallback className="bg-zinc-800 font-bold">{otherMember.username?.[0]?.toUpperCase()}</AvatarFallback>
              </Avatar>
              {isOnline && (
                <div className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 rounded-full border-2 border-black" />
              )}
            </div>
            <div className="flex flex-col justify-center">
              <span className="font-bold text-white text-[15px] leading-tight">{otherMember.name ?? otherMember.username}</span>
              <span className="text-[12px] text-white/50 leading-tight">
                {isOnline ? "Active now" : otherMemberLastReadAt ? `Active ${formatDistanceToNowStrict(new Date(otherMemberLastReadAt))} ago` : "Offline"}
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-1">
        <Button variant="ghost" size="icon" className="text-white hover:bg-white/10 h-10 w-10 rounded-full" onClick={onAudioCall}>
          <Phone className="w-5 h-5" />
        </Button>
        <Button variant="ghost" size="icon" className="text-white hover:bg-white/10 h-10 w-10 rounded-full" onClick={onVideoCall}>
          <Video className="w-[22px] h-[22px]" />
        </Button>
        <Button variant="ghost" size="icon" className="text-white hover:bg-white/10 h-10 w-10 rounded-full ml-1" onClick={onInfoClick}>
          <Info className="w-[22px] h-[22px]" />
        </Button>
      </div>
    </div>
  );
}
