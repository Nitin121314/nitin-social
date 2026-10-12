"use client";

import * as React from "react";
import { ThemeProvider as NextThemesProvider } from "next-themes";
import { Toaster } from "sonner";

export function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider {...props}>
      {children}
      <Toaster 
        theme="dark" 
        position="bottom-center"
        toastOptions={{
          className: "glass-panel border-white/10 text-white rounded-2xl shadow-3d",
        }}
      />
    </NextThemesProvider>
  );
}
