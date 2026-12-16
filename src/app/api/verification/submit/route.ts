import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import {
  canUpgradeVerificationTier,
  getVerificationTierConfig,
  validateCategoryDocuments,
  validateGoldTierDetails,
  validateRedTierDetails,
  type ActiveVerificationTier,
} from "@/lib/verification-tiers";
import { syncUserVerificationExpiry } from "@/server/verification";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;
    const body = await req.json().catch(() => null);
    const applicationId =
      body && typeof body === "object" && typeof (body as Record<string, unknown>).applicationId === "string"
        ? ((body as Record<string, unknown>).applicationId as string).trim()
        : "";

    if (!applicationId) {
      return NextResponse.json(
        { success: false, error: "applicationId is required." },
        { status: 400 }
      );
    }

    const verificationState = await syncUserVerificationExpiry(userId);

    const application = await prisma.verificationApplication.findUnique({
      where: { id: applicationId },
      include: {
        documents: {
          select: {
            id: true,
            documentType: true,
          },
        },
        payments: {
          select: { id: true },
        },
      },
    });

    if (!application || application.userId !== userId) {
      return NextResponse.json(
        { success: false, error: "Verification application not found." },
        { status: 404 }
      );
    }

    if (application.tier !== "RED" && application.tier !== "GOLD") {
      return NextResponse.json(
        {
          success: false,
          error: "Blue Tick applications enter review only after Razorpay payment verification.",
        },
        { status: 400 }
      );
    }

    if (application.payments.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: "Red Tick and Gold Tick applications cannot be associated with payment records.",
        },
        { status: 400 }
      );
    }

    if (application.status !== "DRAFT") {
      return NextResponse.json(
        {
          success: false,
          error: `Only DRAFT applications can be submitted for review (current status: ${application.status}).`,
        },
        { status: 400 }
      );
    }

    const targetTier = application.tier as ActiveVerificationTier;

    if (!canUpgradeVerificationTier(verificationState.verificationTier, targetTier)) {
      return NextResponse.json(
        {
          success: false,
          error: `Your current verification state (${getVerificationTierConfig(verificationState.verificationTier).label}) is not eligible to apply for ${getVerificationTierConfig(targetTier).label}.`,
        },
        { status: 400 }
      );
    }

    const existingUnderReview = await prisma.verificationApplication.findFirst({
      where: {
        userId,
        status: "UNDER_REVIEW",
        id: { not: applicationId },
      },
      select: { id: true },
    });

    if (existingUnderReview) {
      return NextResponse.json(
        { success: false, error: "You already have a verification application under review." },
        { status: 400 }
      );
    }

    if (!application.entityName || application.entityName.trim().length < 2) {
      return NextResponse.json(
        { success: false, error: "Entity / business / organization name is incomplete." },
        { status: 422 }
      );
    }

    if (targetTier === "RED") {
      const detailsCheck = validateRedTierDetails(application.tierDetails);
      if (!detailsCheck.ok) {
        return NextResponse.json({ success: false, error: detailsCheck.error }, { status: 422 });
      }
    } else {
      const detailsCheck = validateGoldTierDetails(
        application.tierDetails,
        application.category,
        application.websiteUrl,
        application.publicPresenceNotes
      );
      if (!detailsCheck.ok) {
        return NextResponse.json({ success: false, error: detailsCheck.error }, { status: 422 });
      }
    }

    const submittedDocTypes = application.documents.map((doc) => doc.documentType);
    const docValidation = validateCategoryDocuments(
      targetTier,
      application.category,
      submittedDocTypes
    );
    if (!docValidation.valid) {
      return NextResponse.json(
        { success: false, error: docValidation.error || "Required supporting documents are missing." },
        { status: 422 }
      );
    }

    const submittedAt = new Date();
    const submitted = await prisma.$transaction(async (tx) => {
      const updated = await tx.verificationApplication.updateMany({
        where: {
          id: applicationId,
          userId,
          status: "DRAFT",
        },
        data: {
          status: "UNDER_REVIEW",
          updatedAt: submittedAt,
        },
      });

      if (updated.count !== 1) {
        return false;
      }

      await tx.verificationAuditLog.create({
        data: {
          applicationId,
          actorId: userId,
          action: "SUBMITTED",
          fromStatus: "DRAFT",
          toStatus: "UNDER_REVIEW",
          note: `${getVerificationTierConfig(targetTier).label} application submitted with ${application.documents.length} encrypted document(s) for manual admin review (no payment required).`,
        },
      });

      await tx.notification.create({
        data: {
          recipientId: userId,
          type: "VERIFICATION_SUBMITTED",
          entityId: applicationId,
        },
      });

      return true;
    });

    if (!submitted) {
      return NextResponse.json(
        { success: false, error: "Application status changed concurrently. Please refresh." },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        applicationId,
        tier: targetTier,
        status: "UNDER_REVIEW",
        requiresPayment: false,
        documentCount: application.documents.length,
      },
    });
  } catch (error) {
    console.error("[POST /api/verification/submit Error]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
