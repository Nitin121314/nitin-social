import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import {
  getVerificationTierConfig,
  isActiveVerificationTier,
  resolveEffectiveProfileTier,
  validateCategoryDocuments,
  type ActiveVerificationTier,
} from "@/lib/verification-tiers";
import { getVerificationTierRank } from "@/server/verification";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const currentUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: true },
    });
    if (currentUser?.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, error: "Forbidden: Admin access required." },
        { status: 403 }
      );
    }

    const { id } = await params;

    const application = await prisma.verificationApplication.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            username: true,
            email: true,
            image: true,
            profile: {
              select: {
                isVerified: true,
                verificationTier: true,
                bio: true,
              },
            },
          },
        },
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
        payments: true,
        subscription: true,
        auditLogs: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            action: true,
            fromStatus: true,
            toStatus: true,
            note: true,
            createdAt: true,
            actorId: true,
          },
        },
      },
    });

    if (!application) {
      return NextResponse.json({ success: false, error: "Application not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, data: application });
  } catch (error) {
    console.error("[GET /api/admin/verifications/[id] Error]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const currentUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: true },
    });
    if (currentUser?.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, error: "Forbidden: Admin access required." },
        { status: 403 }
      );
    }

    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const { action, rejectionReason, adminNotes } = body as {
      action?: string;
      rejectionReason?: string;
      adminNotes?: string;
    };

    if (!action || !["APPROVE", "REJECT"].includes(action)) {
      return NextResponse.json(
        { success: false, error: "Action must be either APPROVE or REJECT." },
        { status: 400 }
      );
    }

    const sanitizedAdminNotes =
      typeof adminNotes === "string" ? adminNotes.trim().slice(0, 1000) || null : undefined;

    const application = await prisma.verificationApplication.findUnique({
      where: { id },
      include: {
        payments: {
          where: { status: "SUCCESS" },
        },
        documents: {
          select: {
            id: true,
            documentType: true,
          },
        },
      },
    });

    if (!application) {
      return NextResponse.json({ success: false, error: "Application not found." }, { status: 404 });
    }

    const appTier: ActiveVerificationTier = isActiveVerificationTier(application.tier)
      ? application.tier
      : "BLUE";
    const tierCfg = getVerificationTierConfig(appTier);

    if (action === "APPROVE") {
      // 1. Application must be strictly in UNDER_REVIEW status
      if (application.status !== "UNDER_REVIEW") {
        return NextResponse.json(
          {
            success: false,
            error: `Cannot approve application with status "${application.status}". Only applications with status "UNDER_REVIEW" can be approved.`,
          },
          { status: 400 }
        );
      }

      // 2. Payment validation applies ONLY to BLUE tier; RED & GOLD never require/create payment
      if (appTier === "BLUE") {
        if (!application.payments || application.payments.length === 0) {
          return NextResponse.json(
            {
              success: false,
              error:
                "Cannot approve application: No verified successful payment (status: SUCCESS) exists for this application.",
            },
            { status: 400 }
          );
        }
      } else {
        const docCheck = validateCategoryDocuments(
          appTier,
          application.category,
          application.documents.map((d) => d.documentType)
        );
        if (!docCheck.valid) {
          return NextResponse.json(
            {
              success: false,
              error: docCheck.error || "Application does not meet supporting document requirements.",
            },
            { status: 400 }
          );
        }
      }

      const now = new Date();
      const periodEnd = new Date(now.getTime() + tierCfg.durationDays * 24 * 60 * 60 * 1000);

      const approved = await prisma.$transaction(async (tx) => {
        // 1. Conditionally mark UNDER_REVIEW -> APPROVED
        const updatedApp = await tx.verificationApplication.updateMany({
          where: { id, status: "UNDER_REVIEW" },
          data: {
            status: "APPROVED",
            reviewerId: session.user.id,
            reviewedAt: now,
            rejectionReason: null,
            ...(sanitizedAdminNotes !== undefined ? { adminNotes: sanitizedAdminNotes } : {}),
          },
        });

        if (updatedApp.count !== 1) {
          return false;
        }

        // 2. Activate badge tier on user profile without ever downgrading a higher active tier
        const existingProfile = await tx.profile.findUnique({
          where: { userId: application.userId },
          select: { isVerified: true, verificationTier: true },
        });
        const existingTier = resolveEffectiveProfileTier(existingProfile);
        const targetProfileTier =
          getVerificationTierRank(appTier) >= getVerificationTierRank(existingTier)
            ? appTier
            : existingTier;

        await tx.profile.upsert({
          where: { userId: application.userId },
          update: {
            isVerified: true,
            verificationTier: targetProfileTier,
          },
          create: {
            userId: application.userId,
            isVerified: true,
            verificationTier: targetProfileTier,
          },
        });

        // 3. Upsert 30-day verification subscription with granted tier
        await tx.verificationSubscription.upsert({
          where: { userId: application.userId },
          update: {
            applicationId: id,
            tier: targetProfileTier,
            status: "ACTIVE",
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
          },
          create: {
            userId: application.userId,
            applicationId: id,
            tier: targetProfileTier,
            status: "ACTIVE",
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
          },
        });

        // 4. Write immutable audit log
        await tx.verificationAuditLog.create({
          data: {
            applicationId: id,
            actorId: session.user.id,
            action: "APPROVED",
            fromStatus: "UNDER_REVIEW",
            toStatus: "APPROVED",
            note:
              sanitizedAdminNotes ||
              `${tierCfg.label} approved by admin for 30 days.`,
          },
        });

        // 5. Send official notification to applicant
        await tx.notification.create({
          data: {
            recipientId: application.userId,
            type: "VERIFICATION_APPROVED",
            entityId: id,
          },
        });

        return true;
      });

      if (!approved) {
        return NextResponse.json(
          { success: false, error: "Application status changed concurrently. Please refresh." },
          { status: 409 }
        );
      }

      return NextResponse.json({
        success: true,
        message: `Application approved successfully. ${tierCfg.label} is now active for this user.`,
      });
    } else {
      if (application.status !== "UNDER_REVIEW") {
        return NextResponse.json(
          {
            success: false,
            error: `Cannot reject application with status "${application.status}". Only applications with status "UNDER_REVIEW" can be rejected.`,
          },
          { status: 400 }
        );
      }

      if (!rejectionReason || rejectionReason.trim().length < 5) {
        return NextResponse.json(
          { success: false, error: "A clear rejection reason (minimum 5 characters) is required." },
          { status: 422 }
        );
      }

      const trimmedReason = rejectionReason.trim();

      const rejected = await prisma.$transaction(async (tx) => {
        const updatedApp = await tx.verificationApplication.updateMany({
          where: { id, status: "UNDER_REVIEW" },
          data: {
            status: "REJECTED",
            rejectionReason: trimmedReason,
            reviewerId: session.user.id,
            reviewedAt: new Date(),
            ...(sanitizedAdminNotes !== undefined ? { adminNotes: sanitizedAdminNotes } : {}),
          },
        });

        if (updatedApp.count !== 1) {
          return false;
        }

        await tx.verificationAuditLog.create({
          data: {
            applicationId: id,
            actorId: session.user.id,
            action: "REJECTED",
            fromStatus: "UNDER_REVIEW",
            toStatus: "REJECTED",
            note: trimmedReason.slice(0, 500),
          },
        });

        await tx.notification.create({
          data: {
            recipientId: application.userId,
            type: "VERIFICATION_REJECTED",
            entityId: id,
          },
        });

        return true;
      });

      if (!rejected) {
        return NextResponse.json(
          { success: false, error: "Application status changed concurrently. Please refresh." },
          { status: 409 }
        );
      }

      return NextResponse.json({
        success: true,
        message: "Application has been rejected with the provided reason.",
      });
    }
  } catch (error) {
    console.error("[POST /api/admin/verifications/[id] Error]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
