"use client";

import { useState } from "react";
import Link from "next/link";
import { NotificationsDropdown } from "@/components/layout/notifications/NotificationsDropdown";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ChevronDown, Check, Globe, UserCheck, Users, PlusSquare } from "lucide-react";
import type { FeedFilterType } from "@/server/queries/feed";

export interface TopHeaderProps {
  activeFilter?: FeedFilterType;
  onFilterChange?: (filter: FeedFilterType) => void;
  className?: string;
}

export function TopHeader({
  activeFilter = "all",
  onFilterChange,
  className = "",
}: TopHeaderProps) {
  const [open, setOpen] = useState(false);

  const handleSelect = (filter: FeedFilterType) => {
    onFilterChange?.(filter);
    setOpen(false);
  };

  return (
    <header
      className={`sticky top-0 z-40 w-full bg-zinc-950/80 backdrop-blur-xl border-b border-white/10 transition-colors ${className}`}
    >
      <div className="max-w-xl mx-auto h-14 px-3 sm:px-4 flex items-center justify-between">
        {/* LEFT: Create Post Button */}
        <div className="flex items-center justify-start w-12 shrink-0">
          <Link
            href="/create"
            className="shrink-0 text-white hover:bg-white/10 transition-colors inline-flex items-center justify-center group h-10 w-10 rounded-full p-0"
            aria-label="Create new post"
          >
            <PlusSquare className="h-6 w-6 shrink-0 group-hover:scale-105 transition-transform" />
          </Link>
        </div>

        {/* CENTER: Clickable "Nitin" Brand Dropdown */}
        <div className="flex items-center justify-center flex-1 min-w-0">
          <DropdownMenu open={open} onOpenChange={setOpen}>
            {/* @ts-expect-error -- Radix UI polymorphic trigger typing */}
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-white/10 active:scale-95 transition-all outline-none group focus-visible:ring-2 focus-visible:ring-white/20 select-none cursor-pointer"
                aria-label="Filter feed: All, Follow, or Following"
              >
                <span className="font-bold text-xl sm:text-2xl tracking-tight text-white group-hover:scale-[1.02] transition-transform">
                  Nitin
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-white/70 transition-transform duration-200 shrink-0 ${
                    open ? "rotate-180 text-white" : "group-hover:text-white"
                  }`}
                />
              </button>
            </DropdownMenuTrigger>

            <DropdownMenuContent
              align="center"
              sideOffset={8}
              className="w-52 p-1.5 rounded-2xl bg-zinc-950/95 backdrop-blur-2xl border border-white/10 shadow-3d z-50 animate-in fade-in-0 zoom-in-95"
            >
              {/* Option 1: All */}
              <DropdownMenuItem
                onClick={() => handleSelect("all")}
                className={`flex items-center justify-between px-3 py-2.5 rounded-xl cursor-pointer text-sm font-medium transition-colors ${
                  activeFilter === "all"
                    ? "bg-white/15 text-white font-semibold"
                    : "text-zinc-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Globe className="h-4 w-4 text-zinc-400" />
                  <span>All</span>
                </div>
                {activeFilter === "all" && <Check className="h-4 w-4 text-white shrink-0" />}
              </DropdownMenuItem>

              {/* Option 2: Follow */}
              <DropdownMenuItem
                onClick={() => handleSelect("follow")}
                className={`flex items-center justify-between px-3 py-2.5 rounded-xl cursor-pointer text-sm font-medium transition-colors ${
                  activeFilter === "follow"
                    ? "bg-white/15 text-white font-semibold"
                    : "text-zinc-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Users className="h-4 w-4 text-zinc-400" />
                  <span>Follow</span>
                </div>
                {activeFilter === "follow" && <Check className="h-4 w-4 text-white shrink-0" />}
              </DropdownMenuItem>

              {/* Option 3: Following */}
              <DropdownMenuItem
                onClick={() => handleSelect("following")}
                className={`flex items-center justify-between px-3 py-2.5 rounded-xl cursor-pointer text-sm font-medium transition-colors ${
                  activeFilter === "following"
                    ? "bg-white/15 text-white font-semibold"
                    : "text-zinc-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <UserCheck className="h-4 w-4 text-zinc-400" />
                  <span>Following</span>
                </div>
                {activeFilter === "following" && <Check className="h-4 w-4 text-white shrink-0" />}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* RIGHT: Notifications Dropdown */}
        <div className="flex items-center justify-end w-12 shrink-0">
          <NotificationsDropdown />
        </div>
      </div>
    </header>
  );
}
