"use client";

import { useState, useEffect } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Heart } from "lucide-react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";

interface Notification {
  id: string;
  type: string;
  isRead: boolean;
  createdAt: string;
  sender: {
    username: string;
    image: string | null;
  } | null;
}

export function NotificationsDropdown({ showLabel }: { showLabel?: boolean } = {}) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    const fetchNotifications = async () => {
      try {
        const res = await fetch("/api/notifications");
        const data = await res.json();
        if (data.success) {
          setNotifications(data.data);
          setUnreadCount(data.data.filter((n: Notification) => !n.isRead).length);
        }
      } catch (err) {
        console.error("Failed to fetch notifications", err);
      }
    };

    fetchNotifications();
    
    // In a real app, you'd use websockets or polling here too
    const interval = setInterval(fetchNotifications, 10000);
    return () => clearInterval(interval);
  }, []);

  const markAsRead = async () => {
    if (unreadCount === 0) return;
    
    setUnreadCount(0); // Optimistic
    try {
      await fetch("/api/notifications/read", { method: "POST" });
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <DropdownMenu onOpenChange={(open) => { if (open) markAsRead(); }}>
      {/* @ts-expect-error -- DialogTrigger Radix type issues */}
      <DropdownMenuTrigger asChild>
        <button
          type="button" 
          className={`relative hover:bg-white/10 transition-colors text-white/70 hover:text-white group inline-flex items-center justify-start ${
            showLabel ? 'w-full h-12 px-3 rounded-xl' : 'h-10 w-10 rounded-full justify-center p-0'
          }`}
        >
          <div className="relative">
            <Heart className="h-6 w-6 group-hover:drop-shadow-[0_0_8px_rgba(255,255,255,0.5)] transition-all" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-red-500 border border-black shadow-[0_0_8px_rgba(239,68,68,0.8)] animate-pulse" />
            )}
          </div>
          {showLabel && <span className="ml-4 text-base font-medium hidden lg:block group-hover:scale-105 transition-transform">Notifications</span>}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 max-h-[450px] overflow-hidden p-0 glass-panel border border-white/10 shadow-3d rounded-2xl bg-zinc-950/80 flex flex-col">
        <div className="p-4 border-b border-white/10 font-bold text-white bg-white/5 sticky top-0 z-10 backdrop-blur-md">
          Notifications
        </div>
        <div className="overflow-y-auto no-scrollbar flex-1 relative">
          <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-purple-600/5 z-0 pointer-events-none" />
          {notifications.length === 0 ? (
            <div className="p-12 text-center text-white/50 text-sm relative z-10 flex flex-col items-center">
              <Heart className="h-8 w-8 mb-3 opacity-20" />
              No recent activity.
            </div>
          ) : (
            <div className="flex flex-col relative z-10">
              {notifications.map((notif, i) => (
                <DropdownMenuItem key={notif.id} className="p-0 cursor-pointer border-b border-white/5 last:border-0 rounded-none focus:bg-white/10 group transition-all">
                  <Link
                    href={
                      notif.type === "FOLLOW_REQUEST"
                        ? "/notifications"
                        : notif.sender
                          ? `/${notif.sender.username}`
                          : "#"
                    }
                    className="flex items-center gap-4 w-full p-4 hover:pl-5 transition-all"
                  >
                    <Avatar className="h-12 w-12 border border-white/10 group-hover:border-white/30 transition-colors shadow-sm">
                      <AvatarImage src={notif.sender?.image || ""} />
                      <AvatarFallback className="bg-zinc-800 text-white">{notif.sender?.username?.[0]?.toUpperCase() || "N"}</AvatarFallback>
                    </Avatar>
                    <div className="flex flex-col flex-1">
                      <p className="text-sm text-white/90 leading-tight">
                        <span className="font-bold text-white group-hover:text-blue-400 transition-colors">{notif.sender?.username || "Someone"}</span>
                        {" "}
                        {notif.type === "LIKE" && <span className="opacity-80">liked your post.</span>}
                        {notif.type === "COMMENT" && <span className="opacity-80">commented on your post.</span>}
                        {notif.type === "FOLLOW" && <span className="opacity-80">started following you.</span>}
                        {notif.type === "FOLLOW_REQUEST" && <span className="opacity-80">requested to follow you.</span>}
                        {notif.type === "FOLLOW_ACCEPTED" && <span className="opacity-80">accepted your follow request.</span>}
                        {notif.type === "MENTION" && <span className="opacity-80">mentioned you.</span>}
                      </p>
                      <span className="text-xs text-white/40 mt-1 font-medium group-hover:text-white/60 transition-colors">
                        {formatDistanceToNow(new Date(notif.createdAt), { addSuffix: true })}
                      </span>
                    </div>
                  </Link>
                </DropdownMenuItem>
              ))}
            </div>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
