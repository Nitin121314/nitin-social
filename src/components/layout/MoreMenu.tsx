"use client";

import { useState, useEffect } from "react";
import { useTheme } from "next-themes";
import { useSession, signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import { 
  Menu, Settings, Clock, Bookmark, Sun, Moon, 
  Users, LogOut, Check, X, Plus, Loader2 
} from "lucide-react";
import { 
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, 
  DropdownMenuSeparator, DropdownMenuTrigger,
  DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent, DropdownMenuPortal
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "sonner";
import Link from "next/link";

interface Account {
  id: string;
  username: string;
  name: string;
  image: string;
  isCurrent: boolean;
}

export function MoreMenu({ isMobile = false }: { isMobile?: boolean }) {
  const { theme, setTheme } = useTheme();
  const { data: session } = useSession();
  const router = useRouter();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [switchingTo, setSwitchingTo] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const fetchAccounts = async () => {
    try {
      const res = await fetch("/api/auth/multi-account");
      if (res.ok) {
        const data = await res.json();
        setAccounts(data.accounts || []);
      }
    } catch (error) {
      console.error("Failed to fetch accounts", error);
    }
  };

  const handleSwitch = async (userId: string) => {
    if (switchingTo) return;
    setSwitchingTo(userId);
    try {
      const res = await fetch("/api/auth/multi-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "switch", userId })
      });
      if (res.ok) {
        window.location.href = "/feed";
      } else {
        toast.error("Failed to switch account");
        fetchAccounts();
      }
    } catch (e) {
      toast.error("An error occurred");
    } finally {
      setSwitchingTo(null);
    }
  };

  const handleRemove = async (e: React.MouseEvent, userId: string, isCurrent: boolean) => {
    e.stopPropagation();
    try {
      const res = await fetch("/api/auth/multi-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "remove", userId })
      });
      if (res.ok) {
        if (isCurrent) {
          await signOut({ callbackUrl: "/login" });
        } else {
          setAccounts(accounts.filter(a => a.id !== userId));
          toast.success("Account removed");
        }
      }
    } catch (e) {
      toast.error("Failed to remove account");
    }
  };

  if (!mounted) return null;

  return (
    <DropdownMenu onOpenChange={(open) => { if (open) fetchAccounts(); }}>
      <DropdownMenuTrigger className={isMobile ? "p-2 flex flex-col items-center justify-center transition-colors text-zinc-400 hover:text-white outline-none" : "flex items-center gap-4 p-3 rounded-xl hover:bg-white/10 transition-colors group lg:justify-start justify-center outline-none w-full cursor-pointer"}>
        {isMobile ? (
          <Menu className="h-6 w-6" />
        ) : (
          <>
            <Menu className="h-6 w-6 shrink-0 transition-transform group-hover:scale-105" />
            <span className="text-base font-medium hidden lg:block group-hover:text-white text-white/70 transition-colors">
              More
            </span>
          </>
        )}
      </DropdownMenuTrigger>
      
      <DropdownMenuContent 
        align={isMobile ? "end" : "start"} 
        side={isMobile ? "top" : "right"}
        alignOffset={isMobile ? 0 : -10}
        sideOffset={10}
        className="w-64 bg-zinc-950 border border-zinc-800 text-white z-[100] rounded-2xl shadow-xl p-2 mb-2"
      >
        <Link href="/settings">
          <DropdownMenuItem className="flex items-center gap-3 p-3 rounded-xl cursor-pointer hover:bg-white/10 transition-colors">
            <Settings className="h-5 w-5 shrink-0" />
            <span className="text-sm font-medium">Settings</span>
          </DropdownMenuItem>
        </Link>
        <Link href="/your-activity">
          <DropdownMenuItem className="flex items-center gap-3 p-3 rounded-xl cursor-pointer hover:bg-white/10 transition-colors">
            <Clock className="h-5 w-5 shrink-0" />
            <span className="text-sm font-medium">Your activity</span>
          </DropdownMenuItem>
        </Link>
        <Link href="/saved">
          <DropdownMenuItem className="flex items-center gap-3 p-3 rounded-xl cursor-pointer hover:bg-white/10 transition-colors">
            <Bookmark className="h-5 w-5 shrink-0" />
            <span className="text-sm font-medium">Saved</span>
          </DropdownMenuItem>
        </Link>

        <DropdownMenuItem 
          onClick={(e) => {
            e.preventDefault(); // keep menu open if desired, or let it close
            setTheme(theme === "dark" ? "light" : "dark");
          }}
          className="flex items-center justify-between p-3 rounded-xl cursor-pointer hover:bg-white/10 transition-colors"
        >
          <div className="flex items-center gap-3">
            {theme === "light" ? <Sun className="h-5 w-5 shrink-0" /> : <Moon className="h-5 w-5 shrink-0" />}
            <span className="text-sm font-medium">Switch appearance</span>
          </div>
        </DropdownMenuItem>

        <DropdownMenuSeparator className="bg-zinc-800 my-2" />

        <DropdownMenuSub>
          <DropdownMenuSubTrigger className="flex items-center gap-3 p-3 rounded-xl cursor-pointer hover:bg-white/10 transition-colors data-[state=open]:bg-white/10">
            <Users className="h-5 w-5 shrink-0" />
            <span className="text-sm font-medium">Switch accounts</span>
          </DropdownMenuSubTrigger>
          <DropdownMenuPortal>
            <DropdownMenuSubContent className="w-64 bg-zinc-950 border border-zinc-800 text-white z-[105] rounded-2xl shadow-xl p-2 mb-2 ml-2">
              <div className="px-2 py-1.5 text-xs font-semibold text-zinc-400 mb-1 uppercase tracking-wider">
                Accounts
              </div>
              <div className="max-h-64 overflow-y-auto no-scrollbar">
                {accounts.map(account => (
                  <DropdownMenuItem
                    key={account.id}
                    onClick={() => { if (!account.isCurrent) handleSwitch(account.id); }}
                    className={`flex items-center gap-3 p-2 rounded-xl cursor-pointer transition-colors ${account.isCurrent ? 'bg-white/5' : 'hover:bg-white/10'} mb-1 relative group`}
                  >
                    <Avatar className="h-8 w-8 shrink-0">
                      <AvatarImage src={account.image || ""} />
                      <AvatarFallback className="bg-zinc-800">{account.name?.[0]?.toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold truncate">{account.username}</div>
                    </div>
                    {switchingTo === account.id ? (
                      <Loader2 className="h-4 w-4 animate-spin text-zinc-400 shrink-0 mr-2" />
                    ) : account.isCurrent ? (
                      <Check className="h-4 w-4 text-blue-500 shrink-0 mr-2" />
                    ) : (
                      <button 
                        onClick={(e) => handleRemove(e, account.id, false)}
                        className="h-6 w-6 rounded-full hover:bg-red-500/20 text-zinc-500 hover:text-red-500 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all shrink-0"
                        title="Remove"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </DropdownMenuItem>
                ))}
              </div>
              <DropdownMenuSeparator className="bg-zinc-800 my-1" />
              <DropdownMenuItem
                onClick={() => router.push("/login?action=add_account")}
                className="flex items-center gap-3 p-2 rounded-xl cursor-pointer hover:bg-white/10 transition-colors"
              >
                <div className="h-8 w-8 rounded-full border border-zinc-800 flex items-center justify-center bg-zinc-900 shrink-0">
                  <Plus className="h-4 w-4 text-zinc-300" />
                </div>
                <span className="text-sm font-medium">Log into existing account</span>
              </DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuPortal>
        </DropdownMenuSub>

        <DropdownMenuSeparator className="bg-zinc-800 my-2" />

        <DropdownMenuItem
          onClick={() => {
            const curr = accounts.find(a => a.isCurrent);
            if (curr) {
              handleRemove({ stopPropagation: () => {} } as any, curr.id, true);
            } else {
              signOut({ callbackUrl: "/login" });
            }
          }}
          className="flex items-center gap-3 p-3 rounded-xl cursor-pointer hover:bg-red-500/10 text-red-500 transition-colors"
        >
          <LogOut className="h-5 w-5 shrink-0" />
          <span className="text-sm font-medium">Log out</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
