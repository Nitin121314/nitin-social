import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { verifyRazorpayPaymentSignature } from "@/lib/razorpay";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;
    const body = await req.json().catch(() => ({}));
    const { applicationId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = body;

    if (!applicationId || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return NextResponse.json(
        { success: false, error: "Missing required payment verification parameters." },
        { status: 400 }
      );
    }

    // 1. Verify payment signature cryptographically using HMAC-SHA256
    const isValidSignature = verifyRazorpayPaymentSignature({
      orderId: razorpayOrderId,
      paymentId: razorpayPaymentId,
      signature: razorpaySignature,
    });

    if (!isValidSignature) {
      return NextResponse.json(
        { success: false, error: "Invalid payment signature. Verification failed." },
        { status: 400 }
      );
    }

    // 2. Idempotency Check: Verify paymentId has not already been processed
    const existingPaymentWithId = await prisma.verificationPayment.findUnique({
      where: { razorpayPaymentId },
    });

    if (existingPaymentWithId && existingPaymentWithId.status === "SUCCESS") {
      return NextResponse.json({
        success: true,
        message: "Payment was already verified. Your application is under review.",
      });
    }

    // 3. Find order record
    const paymentRecord = await prisma.verificationPayment.findUnique({
      where: { razorpayOrderId },
      include: { application: true },
    });

    if (!paymentRecord || paymentRecord.userId !== userId) {
      return NextResponse.json(
        { success: false, error: "Payment order record not found." },
        { status: 404 }
      );
    }

    if (paymentRecord.applicationId !== applicationId) {
      return NextResponse.json(
        { success: false, error: "Payment does not match the specified application." },
        { status: 400 }
      );
    }

    if (paymentRecord.application.tier !== "BLUE") {
      return NextResponse.json(
        {
          success: false,
          error:
            "Payment verification is only permitted for Blue Tick applications. Red Tick and Gold Tick do not support online payment.",
        },
        { status: 400 }
      );
    }

    // 4. Update payment and application atomically
    // IMPORTANT: Payment NEVER automatically grants Blue Tick or sets isVerified = true.
    // It strictly transitions status to "UNDER_REVIEW" pending manual admin review.
    await prisma.$transaction(async (tx) => {
      await tx.verificationPayment.update({
        where: { id: paymentRecord.id },
        data: {
          status: "SUCCESS",
          razorpayPaymentId,
          razorpaySignature,
          paidAt: new Date(),
        },
      });

      await tx.verificationApplication.update({
        where: { id: applicationId },
        data: {
          status: "UNDER_REVIEW",
        },
      });

      await tx.verificationAuditLog.create({
        data: {
          applicationId,
          actorId: userId,
          action: "PAYMENT_VERIFIED",
          fromStatus: paymentRecord.application.status,
          toStatus: "UNDER_REVIEW",
          note: "Blue Tick payment verified; application submitted for admin review.",
        },
      });

      // Send in-app notification to the applicant
      await tx.notification.create({
        data: {
          recipientId: userId,
          type: "VERIFICATION_PAID",
          entityId: applicationId,
        },
      });
    });

    return NextResponse.json({
      success: true,
      message: "Payment successfully verified. Your Blue Tick application is now under review.",
      status: "UNDER_REVIEW",
    });
  } catch (error) {
    console.error("[POST /api/verification/verify-payment Error]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
