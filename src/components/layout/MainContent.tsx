"use client";

import { usePathname } from "next/navigation";

// All auth-only paths that must NOT have sidebar padding
const AUTH_PATHS = ["/login", "/signup", "/forgot-password", "/register"];

function isAuthPath(pathname: string) {
  return AUTH_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

export function MainContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAuth = isAuthPath(pathname);

  return (
    <main
      className={`min-h-screen text-white w-full ${
        isAuth
          ? "" // Auth pages: no sidebar padding, no bottom nav padding
          : "pb-16 md:pb-0 md:pl-[80px] lg:pl-[244px]" // App pages: full sidebar offsets
      }`}
    >
      {children}
    </main>
  );
}
