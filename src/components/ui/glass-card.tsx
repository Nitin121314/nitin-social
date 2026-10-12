import * as React from "react";
import { cn } from "@/lib/utils";

export interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {}

export function GlassCard({ className, ...props }: GlassCardProps) {
  return (
    <div
      className={cn("glass-card overflow-hidden", className)}
      {...props}
    />
  );
}

export function GlassPanel({ className, ...props }: GlassCardProps) {
  return (
    <div
      className={cn("glass-panel", className)}
      {...props}
    />
  );
}
