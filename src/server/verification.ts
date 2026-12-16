// src/server/verification.ts
// Server-only DB helpers for multi-tier verification expiry sync and immutable audit logging.

import prisma from "@/lib/prisma";
import {
  resolveEffectiveProfileTier,
  type VerificationAuditAction,
  type VerificationTier,
} from "@/lib/verification-tiers";

/**
 * Checks if a user's active VerificationSubscription has passed currentPeriodEnd.
 * Preserves legacy verified accounts (where Profile.isVerified = true and no subscription exists).
 * Returns current verification state after syncing any expired subscription.
 */
export async function syncUserVerificationExpiry(userId: string): Promise<{
  isVerified: boolean;
  verificationTier: VerificationTier;
  subscription: {
    id: string;
    applicationId: string;
    tier: string;
    status: string;
    currentPeriodStart: Date;
    currentPeriodEnd: Date;
  } | null;
}> {
  const [profile, subscriptionRaw] = await Promise.all([
    prisma.profile.findUnique({
      where: { userId },
      select: { isVerified: true, verificationTier: true },
    }),
    prisma.verificationSubscription.findUnique({
      where: { userId },
      select: {
        id: true,
        applicationId: true,
        tier: true,
        status: true,
        currentPeriodStart: true,
        currentPeriodEnd: true,
      },
    }),
  ]);

  let subscription = subscriptionRaw;
  let isVerified = profile?.isVerified ?? false;
  let verificationTier = resolveEffectiveProfileTier(profile);

  if (subscription && subscription.status === "ACTIVE") {
    const activeSub = subscription;
    const isExpired = new Date(activeSub.currentPeriodEnd).getTime() <= Date.now();
    if (isExpired) {
      await prisma.$transaction(async (tx) => {
        await tx.verificationSubscription.update({
          where: { id: activeSub.id },
          data: { status: "EXPIRED" },
        });

        await tx.profile.updateMany({
          where: { userId },
          data: {
            isVerified: false,
            verificationTier: "NONE",
          },
        });

        if (activeSub.applicationId) {
          const expiredApps = await tx.verificationApplication.updateMany({
            where: {
              id: activeSub.applicationId,
              status: "APPROVED",
            },
            data: { status: "EXPIRED" },
          });

          if (expiredApps.count > 0) {
            await tx.verificationAuditLog.create({
              data: {
                applicationId: activeSub.applicationId,
                actorId: null,
                action: "EXPIRED",
                fromStatus: "APPROVED",
                toStatus: "EXPIRED",
                note: `30-day ${activeSub.tier} verification subscription expired.`,
              },
            });
          }
        }
      });

      subscription = {
        ...activeSub,
        status: "EXPIRED",
      };
      isVerified = false;
      verificationTier = "NONE";
    }
  }

  return {
    isVerified,
    verificationTier,
    subscription,
  };
}

export async function createVerificationAuditLog(params: {
  applicationId: string;
  actorId?: string | null;
  action: VerificationAuditAction;
  fromStatus?: string | null;
  toStatus?: string | null;
  note?: string | null;
}) {
  return prisma.verificationAuditLog.create({
    data: {
      applicationId: params.applicationId,
      actorId: params.actorId ?? null,
      action: params.action,
      fromStatus: params.fromStatus ?? null,
      toStatus: params.toStatus ?? null,
      note: params.note ?? null,
    },
  });
}

const TIER_RANK_ORDER: Record<VerificationTier, number> = {
  NONE: 0,
  BLUE: 1,
  RED: 2,
  GOLD: 3,
};

export function getVerificationTierRank(tier: VerificationTier): number {
  return TIER_RANK_ORDER[tier];
}
