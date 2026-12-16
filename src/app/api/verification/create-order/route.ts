import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import {
  createRazorpayOrder,
  BLUE_TICK_PRICE_PAISE,
  BLUE_TICK_CURRENCY,
} from "@/lib/razorpay";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;
    const body = await req.json().catch(() => ({}));
    const { applicationId } = body;

    if (!applicationId) {
      return NextResponse.json(
        { success: false, error: "Application ID is required." },
        { status: 400 }
      );
    }

    // Verify application ownership and status
    const application = await prisma.verificationApplication.findUnique({
      where: { id: applicationId },
      include: {
        payments: true,
      },
    });

    if (!application || application.userId !== userId) {
      return NextResponse.json(
        { success: false, error: "Verification application not found." },
        { status: 404 }
      );
    }

    if (application.tier !== "BLUE") {
      return NextResponse.json(
        {
          success: false,
          error:
            "Online payment is only required for Blue Tick applications. Red Tick and Gold Tick applications are manually reviewed without online payment.",
        },
        { status: 400 }
      );
    }

    // If already under review, approved, or expired
    if (application.status === "UNDER_REVIEW") {
      return NextResponse.json(
        { success: false, error: "This application is already paid and under review." },
        { status: 400 }
      );
    }

    if (application.status === "APPROVED") {
      return NextResponse.json(
        { success: false, error: "This application has already been approved." },
        { status: 400 }
      );
    }

    // Check for existing successful payment (duplicate payment protection)
    const existingSuccessfulPayment = application.payments.find(
      (p) => p.status === "SUCCESS"
    );
    if (existingSuccessfulPayment) {
      return NextResponse.json(
        { success: false, error: "Payment has already been completed for this application." },
        { status: 400 }
      );
    }

    // Call Razorpay Order API in TEST/SANDBOX mode
    const receipt = `rcpt_${application.id.replace(/-/g, "").slice(0, 30)}`;
    const orderResult = await createRazorpayOrder({
      amountPaise: BLUE_TICK_PRICE_PAISE,
      receipt,
      notes: {
        userId,
        applicationId: application.id,
      },
    });

    if (!orderResult.success || !orderResult.order) {
      return NextResponse.json(
        { success: false, error: orderResult.error || "Failed to initiate payment order." },
        { status: 502 }
      );
    }

    const razorpayOrder = orderResult.order;

    // Record pending payment in database
    await prisma.verificationPayment.create({
      data: {
        applicationId: application.id,
        userId,
        razorpayOrderId: razorpayOrder.id,
        amountPaise: BLUE_TICK_PRICE_PAISE,
        currency: BLUE_TICK_CURRENCY,
        status: "PENDING",
      },
    });

    return NextResponse.json({
      success: true,
      data: {
        orderId: razorpayOrder.id,
        amount: BLUE_TICK_PRICE_PAISE,
        currency: BLUE_TICK_CURRENCY,
        keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "rzp_test_placeholder",
      },
    });
  } catch (error) {
    console.error("[POST /api/verification/create-order Error]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
