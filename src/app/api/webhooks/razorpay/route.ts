import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { verifyRazorpayWebhookSignature } from "@/lib/razorpay";

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature");

    if (!signature) {
      return NextResponse.json({ success: false, error: "Missing webhook signature" }, { status: 400 });
    }

    const isValid = verifyRazorpayWebhookSignature({ rawBody, signature });
    if (!isValid) {
      return NextResponse.json({ success: false, error: "Invalid webhook signature" }, { status: 400 });
    }

    const event = JSON.parse(rawBody);
    const eventType = event.event;
    const paymentEntity = event.payload?.payment?.entity;

    if (!paymentEntity) {
      return NextResponse.json({ success: true, message: "Ignored event without payment entity" });
    }

    const orderId = paymentEntity.order_id;
    const paymentId = paymentEntity.id;

    if (eventType === "payment.captured") {
      const payment = await prisma.verificationPayment.findUnique({
        where: { razorpayOrderId: orderId },
      });

      if (payment && payment.status !== "SUCCESS") {
        await prisma.$transaction([
          prisma.verificationPayment.update({
            where: { id: payment.id },
            data: {
              status: "SUCCESS",
              razorpayPaymentId: paymentId,
              paidAt: new Date(),
            },
          }),
          prisma.verificationApplication.update({
            where: { id: payment.applicationId },
            data: {
              status: "UNDER_REVIEW",
            },
          }),
        ]);
      }
    } else if (eventType === "payment.failed") {
      const errorDescription = paymentEntity.error_description || "Payment failed";
      await prisma.verificationPayment.updateMany({
        where: { razorpayOrderId: orderId, status: "PENDING" },
        data: {
          status: "FAILED",
          failureReason: errorDescription,
        },
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[Razorpay Webhook Error]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
