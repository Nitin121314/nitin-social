import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";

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
      return NextResponse.json({ success: false, error: "Forbidden: Admin access required." }, { status: 403 });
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
                bio: true,
              },
            },
          },
        },
        documents: {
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
      return NextResponse.json({ success: false, error: "Forbidden: Admin access required." }, { status: 403 });
    }

    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const { action, rejectionReason } = body;

    if (!action || !["APPROVE", "REJECT"].includes(action)) {
      return NextResponse.json(
        { success: false, error: "Action must be either APPROVE or REJECT." },
        { status: 400 }
      );
    }

    const application = await prisma.verificationApplication.findUnique({
      where: { id },
      include: {
        payments: {
          where: { status: "SUCCESS" },
        },
      },
    });

    if (!application) {
      return NextResponse.json({ success: false, error: "Application not found." }, { status: 404 });
    }

    if (action === "APPROVE") {
      // 1. Server-side validation: Application must be strictly in UNDER_REVIEW status
      if (application.status !== "UNDER_REVIEW") {
        return NextResponse.json(
          {
            success: false,
            error: `Cannot approve application with status "${application.status}". Only applications with status "UNDER_REVIEW" can be approved.`,
          },
          { status: 400 }
        );
      }

      // 2. Server-side validation: Must have a verified successful payment (status: "SUCCESS")
      if (!application.payments || application.payments.length === 0) {
        return NextResponse.json(
          {
            success: false,
            error: "Cannot approve application: No verified successful payment (status: SUCCESS) exists for this application.",
          },
          { status: 400 }
        );
      }

      // Execute approval transaction atomically
      const now = new Date();
      const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000); // 30 days safe subscription window

      await prisma.$transaction(async (tx) => {
        // 1. Mark application as APPROVED
        await tx.verificationApplication.update({
          where: { id },
          data: {
            status: "APPROVED",
            reviewerId: session.user.id,
            reviewedAt: now,
            rejectionReason: null,
          },
        });

        // 2. Activate Blue Tick badge on user profile
        await tx.profile.upsert({
          where: { userId: application.userId },
          update: { isVerified: true },
          create: {
            userId: application.userId,
            isVerified: true,
          },
        });

        // 3. Upsert 30-day verification subscription
        await tx.verificationSubscription.upsert({
          where: { userId: application.userId },
          update: {
            applicationId: id,
            status: "ACTIVE",
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
          },
          create: {
            userId: application.userId,
            applicationId: id,
            status: "ACTIVE",
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
          },
        });

        // 4. Send official notification to applicant
        await tx.notification.create({
          data: {
            recipientId: application.userId,
            type: "VERIFICATION_APPROVED",
            entityId: id,
          },
        });
      });

      return NextResponse.json({
        success: true,
        message: "Application approved successfully. Blue Tick is now active for this user.",
      });
    } else {
      // Action is REJECT
      if (!rejectionReason || rejectionReason.trim().length < 5) {
        return NextResponse.json(
          { success: false, error: "A clear rejection reason (minimum 5 characters) is required." },
          { status: 422 }
        );
      }

      await prisma.$transaction(async (tx) => {
        await tx.verificationApplication.update({
          where: { id },
          data: {
            status: "REJECTED",
            rejectionReason: rejectionReason.trim(),
            reviewerId: session.user.id,
            reviewedAt: new Date(),
          },
        });

        await tx.notification.create({
          data: {
            recipientId: application.userId,
            type: "VERIFICATION_REJECTED",
            entityId: id,
          },
        });
      });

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
