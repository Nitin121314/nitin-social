"use client";

import React, { useId } from "react";
import {
  isActiveVerificationTier,
  resolveEffectiveProfileTier,
  type ActiveVerificationTier,
} from "@/lib/verification-tiers";

export type VerificationBadgeSize = "xs" | "sm" | "md" | "lg";

const SIZE_CLASSES: Record<VerificationBadgeSize, string> = {
  xs: "w-3.5 h-3.5",
  sm: "w-4 h-4",
  md: "w-5 h-5",
  lg: "w-6 h-6",
};

const TIER_META: Record<
  ActiveVerificationTier,
  {
    title: string;
    shortLabel: string;
    fillColor: string;
    checkColor: string;
    pillClass: string;
  }
> = {
  BLUE: {
    title: "Verified Blue Tick Account",
    shortLabel: "Blue Tick",
    fillColor: "#1D9BF0",
    checkColor: "#FFFFFF",
    pillClass: "bg-blue-500/15 text-blue-400 border-blue-500/30",
  },
  RED: {
    title: "Verified Business / Professional (Red Tick)",
    shortLabel: "Red Tick",
    fillColor: "#EF4444",
    checkColor: "#FFFFFF",
    pillClass: "bg-red-500/15 text-red-400 border-red-500/30",
  },
  GOLD: {
    title: "Official Verified Gold Account",
    shortLabel: "Gold Tick",
    fillColor: "#F59E0B",
    checkColor: "#18181B",
    pillClass: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  },
};

export function VerificationTierIcon({
  tier,
  size = "sm",
  className = "",
  title,
}: {
  tier: ActiveVerificationTier;
  size?: VerificationBadgeSize;
  className?: string;
  title?: string;
}) {
  const gradientId = useId();
  const meta = TIER_META[tier];
  const label = title || meta.title;

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 align-middle ${className}`}
      title={label}
      aria-label={label}
    >
      <svg
        viewBox="0 0 24 24"
        className={SIZE_CLASSES[size]}
        role="img"
        aria-hidden="true"
      >
        {tier === "GOLD" && (
          <defs>
            <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FDE047" />
              <stop offset="50%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#D97706" />
            </linearGradient>
          </defs>
        )}
        <path
          fill={tier === "GOLD" ? `url(#${gradientId})` : meta.fillColor}
          d="M10.15 1.55c1.13-.8 2.57-.8 3.7 0l1.24.88c.44.31 1 .43 1.53.31l1.48-.34c1.35-.31 2.65.65 2.8 2.03l.18 1.5c.06.53.35 1 .8 1.33l1.24.88c1.13.8 1.48 2.3.77 3.42l-.76 1.3c-.27.46-.35 1.02-.2 1.54l.43 1.46c.38 1.32-.4 2.68-1.74 3.03l-1.46.38c-.52.14-1 .47-1.31.91l-.8 1.25c-.75 1.16-2.25 1.46-3.4.7l-1.3-.86c-.46-.3-1.03-.35-1.55-.17l-1.42.48c-1.3.44-2.7-.4-3.05-1.74l-.38-1.46c-.14-.52-.47-1-.91-1.31l-1.25-.8c-1.16-.75-1.46-2.25-.7-3.4l.86-1.3c.3-.46.35-1.03.17-1.55l-.48-1.42c-.44-1.3.4-2.7 1.74-3.05l1.46-.38c.52-.14 1-.47 1.31-.91l.8-1.25c.75-1.16 2.25-1.46 3.4-.7l1.3.86z"
        />
        <path
          fill={meta.checkColor}
          d="M10.2 15.6l-3.3-3.3 1.4-1.4 1.9 1.9 5.3-5.3 1.4 1.4z"
        />
      </svg>
    </span>
  );
}

export interface VerificationBadgeProps {
  isVerified?: boolean | null;
  verificationTier?: string | null;
  size?: VerificationBadgeSize;
  className?: string;
  showLabel?: boolean;
}

/**
 * Shared user verification badge.
 * Strictly renders ONLY when `isVerified === true` and resolves to an active tier (`BLUE`, `RED`, `GOLD`).
 * Pending or draft verification applications never render a badge.
 */
export function VerificationBadge({
  isVerified,
  verificationTier,
  size = "sm",
  className = "",
  showLabel = false,
}: VerificationBadgeProps) {
  if (isVerified !== true) {
    return null;
  }

  const effectiveTier = resolveEffectiveProfileTier({
    isVerified,
    verificationTier,
  });

  if (!isActiveVerificationTier(effectiveTier)) {
    return null;
  }

  const meta = TIER_META[effectiveTier];

  if (showLabel) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-semibold ${meta.pillClass} ${className}`}
        title={meta.title}
      >
        <VerificationTierIcon tier={effectiveTier} size={size} title={meta.title} />
        <span>{meta.shortLabel}</span>
      </span>
    );
  }

  return <VerificationTierIcon tier={effectiveTier} size={size} className={className} />;
}
