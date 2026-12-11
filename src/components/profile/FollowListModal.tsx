"use client";

import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Search, Loader2 } from "lucide-react";
import Link from "next/link";
import { getFollowers, getFollowing, getBulkFollowStatuses } from "@/server/queries/follow-list";
import FollowButton, { type FollowButtonStatus } from "@/app/[username]/FollowButton";
import { useSession } from "next-auth/react";

interface FollowListModalProps {
  children: React.ReactNode;
  username: string;
  type: "followers" | "following";
}

type UserType = {
  id: string;
  name: string | null;
  username: string | null;
  image: string | null;
};

export function FollowListModal({ children, username, type }: FollowListModalProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState<UserType[]>([]);
  const [search, setSearch] = useState("");
  const [followingMap, setFollowingMap] = useState<Record<string, FollowButtonStatus>>({});
  
  const { data: session } = useSession();
  const currentUserId = session?.user?.id;

  useEffect(() => {
    if (open) {
      loadData();
    }
  }, [open, username, type]);

  const loadData = async () => {
    setLoading(true);
    try {
      const data = type === "followers" 
        ? await getFollowers(username)
        : await getFollowing(username);
        
      setUsers(data as UserType[]);

      if (currentUserId && data.length > 0) {
        const targetIds = data.map((u: UserType) => u.id);
        const followStatus = await getBulkFollowStatuses(targetIds);
        setFollowingMap(followStatus);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const filteredUsers = users.filter((u) => {
    const s = search.toLowerCase();
    return (
      u.username?.toLowerCase().includes(s) || 
      u.name?.toLowerCase().includes(s)
    );
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className="cursor-pointer hover:opacity-80 transition-opacity text-left w-full">
        {children}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md bg-zinc-950 border-white/10 text-white rounded-2xl overflow-hidden p-0 max-h-[85vh] flex flex-col">
        <DialogHeader className="p-4 border-b border-white/10 flex flex-row items-center justify-between sticky top-0 bg-zinc-950 z-10">
          <DialogTitle className="text-lg font-bold">
            {type === "followers" ? "Followers" : "Following"}
          </DialogTitle>
        </DialogHeader>
        
        <div className="p-3 bg-zinc-950">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/50" />
            <Input 
              placeholder={`Search ${type}...`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 bg-white/5 border-white/10 text-white placeholder:text-white/40 rounded-xl"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar p-2">
          {loading ? (
            <div className="flex justify-center items-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-white/50" />
            </div>
          ) : users.length === 0 ? (
            <div className="text-center py-12 text-white/50">
              0 {type}
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="text-center py-12 text-white/50">
              No results found.
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              {filteredUsers.map((user) => (
                <div key={user.id} className="flex items-center justify-between p-2 rounded-xl hover:bg-white/5 transition-colors">
                  <Link 
                    href={`/${user.username}`} 
                    className="flex items-center gap-3 flex-1 min-w-0"
                    onClick={() => setOpen(false)}
                  >
                    <Avatar className="h-12 w-12 border border-white/10 shrink-0">
                      <AvatarImage src={user.image || ""} />
                      <AvatarFallback className="bg-zinc-800 text-white font-bold">
                        {(user.name ?? user.username ?? "?")[0]?.toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex flex-col flex-1 min-w-0">
                      <span className="font-bold text-white text-sm truncate">{user.username}</span>
                      {user.name && <span className="text-white/60 text-xs truncate">{user.name}</span>}
                    </div>
                  </Link>

                  {/* Show FollowButton if it is not the current user */}
                  {currentUserId && currentUserId !== user.id && (
                    <div className="shrink-0 ml-3">
                      <FollowButton
                        targetUserId={user.id}
                        initialStatus={followingMap[user.id] ?? "NONE"}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
