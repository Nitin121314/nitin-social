import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import {
  VERIFICATION_TIER_CONFIG,
  getEligibleUpgradeTiers,
} from "@/lib/verification-tiers";
import { syncUserVerificationExpiry } from "@/server/verification";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;

    // 1. Calculate genuine follower count strictly server-side from Follow records
    const followerCount = await prisma.follow.count({
      where: {
        followingId: userId,
        status: "ACCEPTED",
      },
    });

    // 2. Sync any expired 30-day subscription and resolve current tier
    const verificationState = await syncUserVerificationExpiry(userId);
    const { isVerified, verificationTier, subscription } = verificationState;

    // 3. Fetch latest safe application summary (never expose adminNotes or encrypted binary fileData)
    const latestApplication = await prisma.verificationApplication.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        tier: true,
        applicantType: true,
        category: true,
        followerCountAtSubmit: true,
        fullName: true,
        entityName: true,
        websiteUrl: true,
        tierDetails: true,
        status: true,
        rejectionReason: true,
        createdAt: true,
        updatedAt: true,
        reviewedAt: true,
        documents: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            documentType: true,
            originalName: true,
            mimeType: true,
            fileSizeBytes: true,
            createdAt: true,
          },
        },
        payments: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            razorpayOrderId: true,
            amountPaise: true,
            currency: true,
            status: true,
            paidAt: true,
          },
        },
      },
    });

    let daysRemaining = 0;
    if (subscription?.currentPeriodEnd && subscription.status === "ACTIVE") {
      const msLeft = new Date(subscription.currentPeriodEnd).getTime() - Date.now();
      daysRemaining = Math.max(0, Math.ceil(msLeft / (1000 * 60 * 60 * 24)));
    }

    const isUnderReview = latestApplication?.status === "UNDER_REVIEW";
    const eligibleUpgradeTiers = isUnderReview ? [] : getEligibleUpgradeTiers(verificationTier);
    const canApply = !isUnderReview && eligibleUpgradeTiers.length > 0;

    return NextResponse.json({
      success: true,
      data: {
        followerCount,
        meetsFollowerThreshold: followerCount >= 20000,
        isVerified,
        verificationTier,
        isUnderReview,
        canApply,
        eligibleUpgradeTiers,
        latestApplication,
        subscription: subscription
          ? {
              ...subscription,
              daysRemaining,
            }
          : null,
        tierConfigs: {
          BLUE: VERIFICATION_TIER_CONFIG.BLUE,
          RED: VERIFICATION_TIER_CONFIG.RED,
          GOLD: VERIFICATION_TIER_CONFIG.GOLD,
        },
      },
    });
  } catch (error) {
    console.error("[GET /api/verification/status Error]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
