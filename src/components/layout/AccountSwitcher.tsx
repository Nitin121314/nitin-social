"use client";

import { useEffect, useState } from "react";
import { useSession, signOut } from "next-auth/react";
import { useRouter, usePathname } from "next/navigation";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Check, Plus, X, LogOut, Loader2, User } from "lucide-react";
import { toast } from "sonner";
import Link from "next/link";

interface Account {
  id: string;
  username: string;
  name: string;
  image: string;
  isCurrent: boolean;
}

export function AccountSwitcher({ showLabel = false }: { showLabel?: boolean }) {
  const { data: session, status } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [switchingTo, setSwitchingTo] = useState<string | null>(null);

  const fetchAccounts = async () => {
    try {
      const res = await fetch("/api/auth/multi-account");
      if (res.ok) {
        const data = await res.json();
        setAccounts(data.accounts || []);
      }
    } catch (error) {
      console.error("Failed to fetch multi-accounts", error);
    }
  };

  useEffect(() => {
    if (status === "authenticated") {
      fetchAccounts();
    }
  }, [status]);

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
        window.location.href = "/feed"; // full reload to reset session state
      } else {
        const err = await res.json();
        toast.error(err.error || "Failed to switch account");
        if (res.status === 401 || res.status === 404) {
          fetchAccounts(); // refresh if token expired
        }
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
          toast.success("Account removed from device");
        }
      }
    } catch (e) {
      toast.error("Failed to remove account");
    }
  };

  if (status !== "authenticated" || !session?.user) return null;

  const isActiveProfile = pathname === `/${session.user.username}`;

  return (
    <DropdownMenu onOpenChange={(open) => { if (open) fetchAccounts(); }}>
      <DropdownMenuTrigger className="w-full outline-none focus:outline-none">
        <div 
          className={`flex items-center gap-4 p-3 rounded-xl hover:bg-white/10 transition-colors group lg:justify-start justify-center outline-none w-full cursor-pointer`}
          title={showLabel ? "" : "Profile & Accounts"}
        >
          <Avatar className={`h-8 w-8 shrink-0 border-2 transition-colors ${isActiveProfile ? 'border-white' : 'border-transparent group-hover:border-white/50'}`}>
            <AvatarImage src={session.user.image || ""} />
            <AvatarFallback className="bg-zinc-800 text-white">{(session.user.name ?? session.user.username ?? "?")?.[0]?.toUpperCase()}</AvatarFallback>
          </Avatar>
          {showLabel && (
            <span className="text-base font-medium hidden lg:block group-hover:text-white text-white/70 transition-colors">
              Profile
            </span>
          )}
        </div>
      </DropdownMenuTrigger>
      
      <DropdownMenuContent align="end" alignOffset={-10} className="w-64 bg-zinc-950 border-zinc-800 text-white z-[100] rounded-2xl shadow-xl p-2 mb-2">
        
        <Link href={`/${session.user.username || 'settings'}`}>
          <DropdownMenuItem className="flex items-center gap-3 p-3 rounded-xl cursor-pointer hover:bg-white/10 transition-colors group">
            <div className="h-10 w-10 rounded-full border border-zinc-800 flex items-center justify-center bg-zinc-900 shrink-0 group-hover:bg-zinc-800 transition-colors">
              <User className="h-5 w-5 text-zinc-300" />
            </div>
            <span className="text-sm font-medium">Go to Profile</span>
          </DropdownMenuItem>
        </Link>
        
        <DropdownMenuSeparator className="bg-zinc-800 my-2" />

        <div className="px-2 py-1.5 text-xs font-semibold text-zinc-400 mb-1 uppercase tracking-wider">
          Switch accounts
        </div>

        <div className="max-h-64 overflow-y-auto no-scrollbar">
          {accounts.map(account => (
            <DropdownMenuItem
              key={account.id}
              onClick={() => { if (!account.isCurrent) handleSwitch(account.id); }}
              className={`flex items-center gap-3 p-2 rounded-xl cursor-pointer transition-colors ${account.isCurrent ? 'bg-white/5' : 'hover:bg-white/10'} mb-1 relative group`}
            >
              <Avatar className="h-10 w-10 shrink-0">
                <AvatarImage src={account.image || ""} />
                <AvatarFallback className="bg-zinc-800">{account.name?.[0]?.toUpperCase()}</AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold truncate">{account.username}</div>
                <div className="text-xs text-zinc-400 truncate">{account.name}</div>
              </div>
              
              {switchingTo === account.id ? (
                <Loader2 className="h-5 w-5 animate-spin text-zinc-400 shrink-0 mr-2" />
              ) : account.isCurrent ? (
                <Check className="h-5 w-5 text-blue-500 shrink-0 mr-2" />
              ) : (
                <button 
                  onClick={(e) => handleRemove(e, account.id, false)}
                  className="h-8 w-8 rounded-full hover:bg-red-500/20 text-zinc-500 hover:text-red-500 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all shrink-0"
                  title="Remove from device"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </DropdownMenuItem>
          ))}
        </div>
        
        <DropdownMenuItem
          onClick={() => router.push("/login?action=add_account")}
          className="flex items-center gap-3 p-3 rounded-xl cursor-pointer hover:bg-white/10 transition-colors mt-1"
        >
          <div className="h-10 w-10 rounded-full border border-zinc-800 flex items-center justify-center bg-zinc-900 shrink-0">
            <Plus className="h-5 w-5 text-zinc-300" />
          </div>
          <span className="text-sm font-medium">Log into existing account</span>
        </DropdownMenuItem>
        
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
          <div className="h-10 w-10 rounded-full flex items-center justify-center shrink-0">
            <LogOut className="h-5 w-5" />
          </div>
          <span className="text-sm font-medium">Log out {session?.user?.username ? `@${session.user.username}` : ''}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
