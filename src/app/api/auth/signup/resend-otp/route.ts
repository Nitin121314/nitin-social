import { NextResponse } from "next/server";
import { db } from "@/server/db/prisma";
import bcrypt from "bcryptjs";
import {
  generateRandom6DigitOtp,
  sendMessageCentralVerification,
  formatMessageCentralVerificationHash,
} from "@/lib/otp-service";
import { sendEmailVerificationOtp } from "@/lib/email-service";
import { checkRateLimit, hashIdentifier, getClientIp } from "@/lib/rate-limit";
import { isDevOtpMode } from "@/lib/env";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { pendingSignupId, channel } = body;

    // 1. Input presence validation
    if (!pendingSignupId || !channel) {
      return NextResponse.json(
        { success: false, error: "Missing required parameters: pendingSignupId and channel ('mobile' or 'email') are required." },
        { status: 400 }
      );
    }

    if (!["mobile", "email"].includes(channel)) {
      return NextResponse.json(
        { success: false, error: "Invalid channel. Allowed values are 'mobile' or 'email'." },
        { status: 400 }
      );
    }

    // 2. Fetch PendingSignup record
    const pendingRecord = await db.pendingSignup.findUnique({
      where: { id: String(pendingSignupId) },
    });

    if (!pendingRecord) {
      return NextResponse.json(
        { success: false, error: "Registration session not found. Please start signup again." },
        { status: 404 }
      );
    }

    // 3. Overall registration session expiry
    if (new Date() > pendingRecord.expiresAt) {
      return NextResponse.json(
        { success: false, error: "Registration session has expired. Please start signup again." },
        { status: 400 }
      );
    }

    // 4. Validate prerequisites based on channel
    if (channel === "email" && !pendingRecord.email) {
      return NextResponse.json(
        { success: false, error: "No email address registered for this pending signup." },
        { status: 400 }
      );
    }

    if (channel === "email" && !pendingRecord.mobileVerified) {
      return NextResponse.json(
        { success: false, error: "Please verify mobile number before requesting email verification." },
        { status: 403 }
      );
    }

    // 5. Cooldown check: minimum 60 seconds since last OTP was sent
    const secondsSinceLast = (Date.now() - new Date(pendingRecord.otpSentAt).getTime()) / 1000;
    if (secondsSinceLast < 60) {
      const remaining = Math.ceil(60 - secondsSinceLast);
      return NextResponse.json(
        {
          success: false,
          error: `Please wait ${remaining} seconds before requesting a new code.`,
          retryAfter: remaining,
        },
        { status: 429 }
      );
    }

    // 6. Rate limits
    const ip = getClientIp(req);
    const ipLimit = await checkRateLimit("otp_signup_ip", ip, 5, 60 * 60 * 1000);
    if (!ipLimit.success) {
      return NextResponse.json(
        { success: false, error: "Too many attempts from this network. Please try again later." },
        { status: 429 }
      );
    }

    if (channel === "mobile") {
      const hashedMobile = hashIdentifier(pendingRecord.mobileNumber);
      const mobileLimit = await checkRateLimit("otp_signup_mobile", hashedMobile, 3, 60 * 60 * 1000);
      if (!mobileLimit.success) {
        return NextResponse.json(
          { success: false, error: "Too many OTP requests for this mobile number. Please try again later." },
          { status: 429 }
        );
      }
    } else {
      const hashedEmail = hashIdentifier(pendingRecord.email!);
      const emailLimit = await checkRateLimit("otp_signup_email", hashedEmail, 3, 60 * 60 * 1000);
      if (!emailLimit.success) {
        return NextResponse.json(
          { success: false, error: "Too many OTP requests for this email address. Please try again later." },
          { status: 429 }
        );
      }
    }

    // 7. Generate/dispatch OTP FIRST and only update PendingSignup after successful send
    if (channel === "mobile") {
      if (isDevOtpMode()) {
        const otp = generateRandom6DigitOtp();
        const newHash = await bcrypt.hash(otp, 10);

        await db.pendingSignup.update({
          where: { id: pendingRecord.id },
          data: {
            mobileOtpHash: newHash,
            mobileVerified: false,
            otpSentAt: new Date(),
            attempts: 0, // Reset attempt counter for new OTP
          },
        });

        console.log(`[DEV OTP] Resent Mobile Signup OTP for ${pendingRecord.mobileNumber}: ${otp}`);
      } else {
        let verificationId: string;
        try {
          verificationId = await sendMessageCentralVerification(pendingRecord.mobileNumber, 6);
        } catch (mcErr: unknown) {
          const errorMessage = mcErr instanceof Error ? mcErr.message : "Failed to trigger SMS resend";
          console.error("[MessageCentral Resend Error]:", errorMessage);
          return NextResponse.json(
            { success: false, error: "Failed to resend SMS. Please try again later." },
            { status: 500 }
          );
        }

        await db.pendingSignup.update({
          where: { id: pendingRecord.id },
          data: {
            mobileOtpHash: formatMessageCentralVerificationHash(verificationId),
            mobileVerified: false,
            otpSentAt: new Date(),
            attempts: 0, // Reset attempt counter for new OTP
          },
        });
      }
    } else {
      const otp = generateRandom6DigitOtp();
      const newHash = await bcrypt.hash(otp, 10);

      try {
        await sendEmailVerificationOtp(pendingRecord.email!, otp);
      } catch (emailErr: unknown) {
        const errorMessage = emailErr instanceof Error ? emailErr.message : "Failed to trigger email resend";
        console.error("[Email Resend Error]:", errorMessage);
        return NextResponse.json(
          { success: false, error: "Failed to send verification email. Please try again." },
          { status: 500 }
        );
      }

      await db.pendingSignup.update({
        where: { id: pendingRecord.id },
        data: {
          emailOtpHash: newHash,
          emailVerified: false,
          otpSentAt: new Date(),
          attempts: 0, // Reset attempt counter for new OTP
        },
      });
    }

    return NextResponse.json({
      success: true,
      message: `A new verification code has been sent via ${channel}.`,
      channel,
      expiresInSeconds: 300,
      resendCooldownSeconds: 60,
    });
  } catch (error) {
    console.error("[POST /api/auth/signup/resend-otp Error]:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
