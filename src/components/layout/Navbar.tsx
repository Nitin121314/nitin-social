"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { Home, Film, MessageCircle, Search, PlusSquare } from "lucide-react";
import { NotificationsDropdown } from "@/components/layout/notifications/NotificationsDropdown";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { BrandIcon } from "@/components/ui/BrandIcon";
import { MoreMenu } from "@/components/layout/MoreMenu";


// Auth-only paths — never show the main navigation here
const AUTH_PATHS = ["/login", "/signup", "/forgot-password", "/register"];

function isAuthPath(pathname: string) {
  return AUTH_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

export function Navbar() {
  const { data: session } = useSession();
  const pathname = usePathname();

  // Always hide on auth pages regardless of session state
  if (isAuthPath(pathname)) {
    return null;
  }

  // Hide on root landing page when not logged in
  if (!session && pathname === "/") {
    return null;
  }

  const navItems = [
    { href: "/feed", icon: Home, label: "Home" },
    { href: "/explore", icon: Search, label: "Search" },
    { href: "/reels", icon: Film, label: "Reels" },
    { href: "/messages", icon: MessageCircle, label: "Messages" },
  ];

  // Mobile Bottom Nav (< 768px)
  const renderMobileNav = () => (
    <div className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-zinc-950/95 backdrop-blur-md border-t border-white/10 pb-safe">
      <nav className="flex items-center justify-around h-14 px-1 sm:px-4">
        <Link href="/feed" className={`p-2 flex flex-col items-center justify-center transition-colors ${pathname === '/feed' ? 'text-white' : 'text-zinc-400'}`}>
          <Home className="h-6 w-6" />
        </Link>
        <Link href="/explore" className={`p-2 flex flex-col items-center justify-center transition-colors ${pathname === '/explore' ? 'text-white' : 'text-zinc-400'}`}>
          <Search className="h-6 w-6" />
        </Link>
        <Link href="/reels" className={`p-2 flex flex-col items-center justify-center transition-colors ${pathname === '/reels' ? 'text-white' : 'text-zinc-400'}`}>
          <Film className="h-6 w-6" />
        </Link>
        <Link href="/messages" className={`p-2 flex flex-col items-center justify-center transition-colors ${pathname === '/messages' ? 'text-white' : 'text-zinc-400'}`}>
          <MessageCircle className="h-6 w-6" />
        </Link>
        
        {session?.user && (
          <>
            <Link href={`/${session.user.username || 'settings'}`} className="p-2 flex flex-col items-center justify-center transition-colors">
              <Avatar className={`h-7 w-7 border-2 transition-colors ${pathname === `/${session.user.username}` ? 'border-white' : 'border-transparent'}`}>
                <AvatarImage src={session.user.image || ""} />
                <AvatarFallback className="bg-zinc-800 text-white">{(session.user.name ?? session.user.username ?? "?")?.[0]?.toUpperCase()}</AvatarFallback>
              </Avatar>
            </Link>
            <MoreMenu isMobile />
          </>
        )}
      </nav>
    </div>
  );

  // Desktop Left Sidebar (>= 768px)
  const renderDesktopNav = () => (
    <div className="hidden md:flex flex-col fixed left-0 top-0 h-screen z-50 border-r border-white/10 bg-zinc-950 transition-all w-[80px] lg:w-[244px] py-6 px-2 lg:px-4">
      {/* App Identity */}
      <div className="mb-8 px-2 flex items-center h-10">
        <Link href="/feed" className="flex items-center gap-3 group outline-none">
          <BrandIcon size={32} className="group-hover:scale-105 transition-transform shrink-0" />
          <span className="font-bold text-xl hidden lg:block tracking-tight text-white">Nitin Social</span>
        </Link>
      </div>

      {/* Nav Links */}
      <nav className="flex-1 flex flex-col gap-2 overflow-y-auto no-scrollbar">
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          const Icon = item.icon;
          
          return (
            <Link 
              key={item.href} 
              href={item.href}
              className={`relative flex items-center gap-4 p-3 rounded-xl transition-all group ${
                isActive ? 'font-bold' : 'hover:bg-white/10 text-white/70 hover:text-white'
              } lg:justify-start justify-center`}
              title={item.label}
            >
              <Icon className={`h-6 w-6 shrink-0 transition-transform group-hover:scale-105 ${isActive ? 'text-white' : ''}`} />
              <span className={`text-base hidden lg:block ${isActive ? 'text-white' : ''}`}>{item.label}</span>
            </Link>
          );
        })}

        <div className="my-1 lg:my-2" />
        
        {/* Actions */}
        <div className="flex flex-col gap-2">
          <NotificationsDropdown showLabel />
          <Link
            href="/create"
            className={`relative flex items-center gap-4 p-3 rounded-xl transition-all group ${
              pathname === "/create" ? "font-bold text-white bg-white/10" : "hover:bg-white/10 text-white/70 hover:text-white"
            } lg:justify-start justify-center`}
            title="Create"
            aria-label="Create new post"
          >
            <PlusSquare className={`h-6 w-6 shrink-0 transition-transform group-hover:scale-105 ${pathname === "/create" ? "text-white" : ""}`} />
            <span className={`text-base hidden lg:block ${pathname === "/create" ? "text-white" : ""}`}>Create</span>
          </Link>
        </div>
      </nav>

      {/* Bottom Profile Link */}
      <div className="mt-auto pt-4 flex flex-col gap-2">
        <Link 
          href={`/${session?.user?.username || 'settings'}`} 
          className={`flex items-center gap-4 p-3 rounded-xl transition-all group lg:justify-start justify-center outline-none w-full ${pathname === `/${session?.user?.username}` ? 'font-bold' : 'hover:bg-white/10 text-white/70 hover:text-white'}`}
          title="Profile"
        >
          <Avatar className={`h-8 w-8 shrink-0 border-2 transition-colors ${pathname === `/${session?.user?.username}` ? 'border-white' : 'border-transparent group-hover:border-white/50'}`}>
            <AvatarImage src={session?.user?.image || ""} />
            <AvatarFallback className="bg-zinc-800 text-white">{(session?.user?.name ?? session?.user?.username ?? "?")?.[0]?.toUpperCase()}</AvatarFallback>
          </Avatar>
          <span className={`text-base font-medium hidden lg:block transition-colors ${pathname === `/${session?.user?.username}` ? 'text-white' : 'group-hover:text-white text-white/70'}`}>
            Profile
          </span>
        </Link>
        <MoreMenu />
      </div>
    </div>
  );

  return (
    <>
      {renderMobileNav()}
      {renderDesktopNav()}
    </>
  );
}
