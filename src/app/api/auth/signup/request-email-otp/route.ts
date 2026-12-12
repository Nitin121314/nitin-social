import { NextResponse } from "next/server";
import { db } from "@/server/db/prisma";
import bcrypt from "bcryptjs";
import { generateRandom6DigitOtp } from "@/lib/otp-service";
import { sendEmailVerificationOtp } from "@/lib/email-service";
import { checkRateLimit, hashIdentifier, getClientIp } from "@/lib/rate-limit";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { pendingSignupId, email } = body;

    // 1. Validate presence of session identifier and email
    if (!pendingSignupId) {
      return NextResponse.json(
        { success: false, error: "Missing required parameter: pendingSignupId." },
        { status: 400 }
      );
    }

    if (!email || typeof email !== "string") {
      return NextResponse.json(
        { success: false, error: "Missing or invalid email address.", field: "email" },
        { status: 400 }
      );
    }

    const emailClean = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(emailClean)) {
      return NextResponse.json(
        { success: false, error: "Invalid email address format.", field: "email" },
        { status: 422 }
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

    // 3. Check overall session expiry
    if (new Date() > pendingRecord.expiresAt) {
      return NextResponse.json(
        { success: false, error: "Registration session has expired. Please start signup again." },
        { status: 400 }
      );
    }

    // 4. Verify mobile was already verified (Option A: Mobile OTP is mandatory Step 1)
    if (!pendingRecord.mobileVerified) {
      return NextResponse.json(
        { success: false, error: "Please verify your mobile number first before verifying email." },
        { status: 403 }
      );
    }

    // 5. Check if email is already taken in User table
    const existingUserWithEmail = await db.user.findUnique({
      where: { email: emailClean },
      select: { id: true },
    });
    if (existingUserWithEmail) {
      return NextResponse.json(
        { success: false, error: "This email is already registered to another account. Please use another email or log in.", field: "email" },
        { status: 409 }
      );
    }

    // 6. Rate Limiting: 3 OTP requests / email / hour, 5 / IP / hour
    const ip = getClientIp(req);
    const ipLimit = await checkRateLimit("otp_signup_ip", ip, 5, 60 * 60 * 1000);
    if (!ipLimit.success) {
      return NextResponse.json(
        { success: false, error: "Too many attempts from this network. Please try again later." },
        { status: 429 }
      );
    }

    const hashedEmail = hashIdentifier(emailClean);
    const emailLimit = await checkRateLimit("otp_signup_email", hashedEmail, 3, 60 * 60 * 1000);
    if (!emailLimit.success) {
      return NextResponse.json(
        { success: false, error: "Too many OTP requests for this email address. Please try again later." },
        { status: 429 }
      );
    }

    // 7. 60-second resend cooldown check (applies if email code was already dispatched)
    if (pendingRecord.emailOtpHash) {
      const secondsSinceLast = (Date.now() - new Date(pendingRecord.otpSentAt).getTime()) / 1000;
      if (secondsSinceLast < 60) {
        const remaining = Math.ceil(60 - secondsSinceLast);
        return NextResponse.json(
          { success: false, error: `Please wait ${remaining} seconds before requesting a new code.`, retryAfter: remaining },
          { status: 429 }
        );
      }
    }

    // 8. Generate 6-digit OTP and hash before delivery
    const otp = generateRandom6DigitOtp();
    const emailOtpHash = await bcrypt.hash(otp, 10);

    // 9. Send Email OTP via abstraction service before persisting OTP/cooldown state
    try {
      await sendEmailVerificationOtp(emailClean, otp);
    } catch (emailError: unknown) {
      const errorMessage = emailError instanceof Error ? emailError.message : "Failed to deliver email";
      console.error("[Email Verification Dispatch Error]:", errorMessage);
      return NextResponse.json(
        {
          success: false,
          error: "Failed to send verification email. Please try again.",
        },
        { status: 500 }
      );
    }

    // 10. Commit OTP hash and cooldown timestamp only after email delivery succeeds
    const now = new Date();
    await db.pendingSignup.update({
      where: { id: pendingRecord.id },
      data: {
        email: emailClean,
        emailOtpHash,
        emailVerified: false,
        otpSentAt: now,
        attempts: 0,
      },
    });

    return NextResponse.json({
      success: true,
      message: "Verification code sent to your email address.",
      pendingSignupId: pendingRecord.id,
      expiresInSeconds: 300,
      resendCooldownSeconds: 60,
    });
  } catch (error) {
    console.error("[POST /api/auth/signup/request-email-otp Error]:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
