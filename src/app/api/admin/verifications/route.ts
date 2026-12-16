import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { isActiveVerificationTier } from "@/lib/verification-tiers";

export async function GET(req: Request) {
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

    const { searchParams } = new URL(req.url);
    const filterStatus = (searchParams.get("status") || "UNDER_REVIEW").trim().toUpperCase();
    const filterTier = (searchParams.get("tier") || "ALL").trim().toUpperCase();

    const whereClause: { status?: string; tier?: string } = {};
    if (filterStatus !== "ALL") {
      whereClause.status = filterStatus;
    }

    if (filterTier !== "ALL") {
      if (!isActiveVerificationTier(filterTier)) {
        return NextResponse.json(
          { success: false, error: "Invalid tier filter. Must be BLUE, RED, GOLD, or ALL." },
          { status: 400 }
        );
      }
      whereClause.tier = filterTier;
    }

    const applications = await prisma.verificationApplication.findMany({
      where: whereClause,
      orderBy: { createdAt: "desc" },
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
        payments: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            razorpayOrderId: true,
            razorpayPaymentId: true,
            amountPaise: true,
            currency: true,
            status: true,
            paidAt: true,
          },
        },
        subscription: {
          select: {
            id: true,
            tier: true,
            status: true,
            currentPeriodStart: true,
            currentPeriodEnd: true,
          },
        },
        auditLogs: {
          orderBy: { createdAt: "desc" },
          take: 10,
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

    return NextResponse.json({
      success: true,
      data: applications,
    });
  } catch (error) {
    console.error("[GET /api/admin/verifications Error]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
