import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";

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

    // 2. Fetch profile verification state
    const profile = await prisma.profile.findUnique({
      where: { userId },
      select: { isVerified: true },
    });

    // 3. Fetch latest application
    const latestApplication = await prisma.verificationApplication.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        applicantType: true,
        category: true,
        followerCountAtSubmit: true,
        fullName: true,
        websiteUrl: true,
        status: true,
        rejectionReason: true,
        createdAt: true,
        updatedAt: true,
        reviewedAt: true,
        documents: {
          select: {
            id: true,
            documentType: true,
            originalName: true,
            fileSizeBytes: true,
            createdAt: true,
          },
        },
        payments: {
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

    // 4. Fetch subscription if any
    let subscription = await prisma.verificationSubscription.findUnique({
      where: { userId },
      select: {
        id: true,
        applicationId: true,
        status: true,
        currentPeriodStart: true,
        currentPeriodEnd: true,
      },
    });

    let isCurrentlyVerified = profile?.isVerified ?? false;

    // 5. Safe 30-day subscription expiration lifecycle
    // NOTE: If user has NO VerificationSubscription, they are a legacy verified account and must be preserved untouched!
    if (subscription && subscription.status === "ACTIVE") {
      const activeSub = subscription;
      const isExpired = new Date(activeSub.currentPeriodEnd).getTime() <= Date.now();
      if (isExpired) {
        await prisma.$transaction(async (tx) => {
          // A. Mark subscription as EXPIRED
          await tx.verificationSubscription.update({
            where: { id: activeSub.id },
            data: { status: "EXPIRED" },
          });

          // B. Revert Blue Tick badge for this expired subscription
          await tx.profile.update({
            where: { userId },
            data: { isVerified: false },
          });

          // C. Mark related application as EXPIRED if currently approved
          if (activeSub.applicationId) {
            await tx.verificationApplication.updateMany({
              where: {
                id: activeSub.applicationId,
                status: "APPROVED",
              },
              data: { status: "EXPIRED" },
            });
          }
        });

        subscription = {
          ...activeSub,
          status: "EXPIRED",
        };
        isCurrentlyVerified = false;
      }
    }

    let daysRemaining = 0;
    if (subscription?.currentPeriodEnd && subscription.status === "ACTIVE") {
      const msLeft = new Date(subscription.currentPeriodEnd).getTime() - Date.now();
      daysRemaining = Math.max(0, Math.ceil(msLeft / (1000 * 60 * 60 * 24)));
    }

    const isUnderReview = latestApplication?.status === "UNDER_REVIEW";
    const canApply = !isCurrentlyVerified && !isUnderReview;

    return NextResponse.json({
      success: true,
      data: {
        followerCount,
        meetsFollowerThreshold: followerCount >= 20000,
        isVerified: isCurrentlyVerified,
        canApply,
        latestApplication,
        subscription: subscription
          ? {
              ...subscription,
              daysRemaining,
            }
          : null,
      },
    });
  } catch (error) {
    console.error("[GET /api/verification/status Error]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
