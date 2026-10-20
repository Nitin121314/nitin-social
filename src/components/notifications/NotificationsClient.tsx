"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { formatDistanceToNowStrict, isToday, isYesterday, isThisWeek } from "date-fns";
import { Bell, Heart, MessageCircle, UserPlus, AtSign, CheckCircle2, AlertCircle, Shield } from "lucide-react";
import FollowButton from "@/app/[username]/FollowButton";
import Image from "next/image";

type NotificationType = any;

interface NotificationsClientProps {
  notifications: NotificationType[];
  followingMap: Record<string, boolean>;
  mediaMap: Record<string, string>;
  currentUserId: string;
}

export function NotificationsClient({ notifications, followingMap, mediaMap, currentUserId }: NotificationsClientProps) {
  const [activeTab, setActiveTab] = useState<"ALL" | "FOLLOWING" | "COMMENTS" | "FOLLOWS">("ALL");

  const getIcon = (type: string) => {
    switch (type) {
      case "LIKE":
      case "REEL_LIKE":
        return <Heart className="w-3.5 h-3.5 text-white fill-current" />;
      case "COMMENT":
      case "REPLY":
      case "REEL_COMMENT":
        return <MessageCircle className="w-3.5 h-3.5 text-white fill-current" />;
      case "FOLLOW":
      case "FOLLOW_ACCEPTED":
        return <UserPlus className="w-3.5 h-3.5 text-white" />;
      case "MENTION":
        return <AtSign className="w-3.5 h-3.5 text-white" />;
      case "VERIFICATION_APPROVED":
        return <CheckCircle2 className="w-3.5 h-3.5 text-white" />;
      case "VERIFICATION_REJECTED":
        return <AlertCircle className="w-3.5 h-3.5 text-white" />;
      case "VERIFICATION_PAID":
        return <Shield className="w-3.5 h-3.5 text-white" />;
      default:
        return <Bell className="w-3.5 h-3.5 text-white" />;
    }
  };
  
  const getIconContainerColor = (type: string) => {
    switch (type) {
      case "LIKE":
      case "REEL_LIKE":
        return "bg-red-500";
      case "COMMENT":
      case "REPLY":
      case "REEL_COMMENT":
        return "bg-green-500";
      case "FOLLOW":
      case "FOLLOW_ACCEPTED":
      case "VERIFICATION_APPROVED":
        return "bg-blue-500";
      case "VERIFICATION_REJECTED":
        return "bg-red-500";
      case "VERIFICATION_PAID":
        return "bg-indigo-500";
      case "MENTION":
        return "bg-purple-500";
      default:
        return "bg-zinc-600";
    }
  };

  const getMessageText = (type: string) => {
    switch (type) {
      case "LIKE": return "liked your post.";
      case "REEL_LIKE": return "liked your reel.";
      case "COMMENT": return "commented on your post.";
      case "REEL_COMMENT": return "commented on your reel.";
      case "FOLLOW": return "started following you.";
      case "MENTION": return "mentioned you.";
      case "VERIFICATION_APPROVED": return "Congratulations! Your Blue Tick verification was approved.";
      case "VERIFICATION_REJECTED": return "Your Blue Tick verification application was not approved. Tap to view details.";
      case "VERIFICATION_PAID": return "Your ₹299 verification fee was verified. Application is under review.";
      default: return "interacted with you.";
    }
  };

  const getLink = (notif: any) => {
    if (notif.type?.startsWith("VERIFICATION_")) {
      return "/settings/verification";
    }
    if (!notif.sender) return "#";
    if (["FOLLOW", "FOLLOW_ACCEPTED"].includes(notif.type)) {
      return `/${notif.sender.username}`;
    }
    if (notif.type.startsWith("REEL") && notif.entityId) {
      return `/reels`; // or a specific reel route if it exists
    }
    if (notif.entityId) {
      return `/p/${notif.entityId}`;
    }
    return `/${notif.sender.username}`;
  };

  const filteredNotifications = useMemo(() => {
    return notifications.filter(notif => {
      if (activeTab === "ALL") return true;
      if (activeTab === "FOLLOWS") return ["FOLLOW", "FOLLOW_ACCEPTED"].includes(notif.type);
      if (activeTab === "COMMENTS") return ["COMMENT", "REPLY", "REEL_COMMENT", "MENTION"].includes(notif.type);
      if (activeTab === "FOLLOWING") {
        return notif.senderId && followingMap[notif.senderId];
      }
      return true;
    });
  }, [notifications, activeTab, followingMap]);

  const grouped = useMemo(() => {
    const groups: { title: string; items: typeof notifications }[] = [
      { title: "Today", items: [] },
      { title: "Yesterday", items: [] },
      { title: "This week", items: [] },
      { title: "Older", items: [] },
    ];

    filteredNotifications.forEach(n => {
      const date = new Date(n.createdAt);
      if (isToday(date)) groups[0].items.push(n);
      else if (isYesterday(date)) groups[1].items.push(n);
      else if (isThisWeek(date)) groups[2].items.push(n);
      else groups[3].items.push(n);
    });

    return groups.filter(g => g.items.length > 0);
  }, [filteredNotifications]);

  const renderTabs = () => {
    const tabs = [
      { id: "ALL", label: "All" },
      { id: "FOLLOWING", label: "People you follow" },
      { id: "COMMENTS", label: "Comments" },
      { id: "FOLLOWS", label: "Follows" },
    ] as const;

    return (
      <div className="flex gap-2 mb-6 overflow-x-auto no-scrollbar pb-2">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-xl text-[14px] font-semibold whitespace-nowrap transition-colors border ${
              activeTab === tab.id 
                ? "bg-zinc-800 text-white border-zinc-700" 
                : "bg-transparent text-white/60 border-transparent hover:bg-white/5"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 pb-32 min-h-screen">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-white tracking-wide">
          Notifications
        </h1>
      </div>

      {renderTabs()}

      {filteredNotifications.length === 0 ? (
        <div className="py-24 text-center flex flex-col items-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-full border border-white/10 bg-white/5 mb-6 shadow-xl">
            <Bell className="h-10 w-10 text-white/30" />
          </div>
          <h2 className="text-xl font-bold text-white mb-2">No notifications yet</h2>
          <p className="text-white/50 text-sm">When someone interacts with you, you'll see it here.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {grouped.map((group, idx) => (
            <div key={idx}>
              <h3 className="text-[15px] text-white/90 font-bold mb-3 px-1">{group.title}</h3>
              <div className="flex flex-col gap-1">
                {group.items.map((notif) => {
                  const sender = notif.sender;
                  const hasThumbnail = notif.entityId && mediaMap[notif.entityId];
                  const isFollowNotif = ["FOLLOW", "FOLLOW_ACCEPTED"].includes(notif.type);
                  
                  return (
                    <div 
                      key={notif.id}
                      className={`flex items-center gap-3 p-3 rounded-xl transition-colors
                        ${!notif.isRead ? 'bg-white/5' : 'hover:bg-white/5'}
                      `}
                    >
                      {/* Avatar & Icon */}
                      <Link href={sender?.username ? `/${sender.username}` : "/settings/verification"} className="relative shrink-0 group">
                        <Avatar className="h-11 w-11 border border-white/10 group-hover:opacity-80 transition-opacity">
                          <AvatarImage src={sender?.image ?? ""} alt={sender?.username ?? "System"} className="object-cover" />
                          <AvatarFallback className="bg-blue-600 text-white font-bold text-sm">
                            {sender?.username?.[0]?.toUpperCase() ?? "N"}
                          </AvatarFallback>
                        </Avatar>
                        <div className={`absolute -bottom-1 -right-1 rounded-full p-[3px] border-2 border-black ${getIconContainerColor(notif.type)}`}>
                          {getIcon(notif.type)}
                        </div>
                      </Link>

                      {/* Content */}
                      <Link href={getLink(notif)} className="flex-1 min-w-0 flex flex-col justify-center">
                        <div className="text-[14px] text-white/90 leading-snug">
                          <span className="font-bold text-white hover:underline mr-1">
                            {sender?.username ?? (notif.type?.startsWith("VERIFICATION_") ? "Nitin Social" : "Someone")}
                          </span>
                          <span className="text-white/80">
                            {getMessageText(notif.type)}
                          </span>
                          <span className="text-white/40 ml-1 whitespace-nowrap">
                            {formatDistanceToNowStrict(new Date(notif.createdAt), { addSuffix: false }).replace(' days', 'd').replace(' hours', 'h').replace(' minutes', 'm').replace(' seconds', 's')}
                          </span>
                        </div>
                      </Link>
                      
                      {/* Trailing action: Follow button OR Thumbnail */}
                      <div className="shrink-0 flex items-center ml-2">
                        {isFollowNotif && sender && sender.id !== currentUserId ? (
                          <div className="w-[100px]">
                            <FollowButton targetUserId={sender.id} initialIsFollowing={!!followingMap[sender.id]} />
                          </div>
                        ) : hasThumbnail ? (
                          <Link href={getLink(notif)}>
                            <div className="h-11 w-11 rounded-md overflow-hidden bg-zinc-800 border border-white/10 hover:opacity-80 transition-opacity relative">
                              <Image 
                                src={mediaMap[notif.entityId!]} 
                                alt="Post thumbnail"
                                fill
                                className="object-cover"
                                unoptimized
                              />
                            </div>
                          </Link>
                        ) : null}
                      </div>

                      {!notif.isRead && (
                        <div className="h-2 w-2 bg-blue-500 rounded-full shrink-0 ml-1 shadow-[0_0_8px_rgba(59,130,246,0.8)]" />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
