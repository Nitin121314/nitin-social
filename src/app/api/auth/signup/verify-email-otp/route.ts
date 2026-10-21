import { NextResponse } from "next/server";
import { db } from "@/server/db/prisma";
import bcrypt from "bcryptjs";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { pendingSignupId, otp } = body;

    // 1. Input presence validation
    if (!pendingSignupId || !otp) {
      return NextResponse.json(
        { success: false, error: "Missing required parameters: pendingSignupId and otp are required." },
        { status: 400 }
      );
    }

    const cleanOtp = String(otp).trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      return NextResponse.json(
        { success: false, error: "Invalid verification code format. Must be a 6-digit number." },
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

    // 3. Overall registration session expiration
    if (new Date() > pendingRecord.expiresAt) {
      return NextResponse.json(
        { success: false, error: "Registration session has expired. Please start signup again." },
        { status: 400 }
      );
    }

    // 4. Check if active email OTP hash exists
    if (!pendingRecord.emailOtpHash) {
      return NextResponse.json(
        { success: false, error: "No active email verification code found or code already used. Please request a new code." },
        { status: 400 }
      );
    }

    // 5. Max 5 attempts check
    if (pendingRecord.attempts >= 5) {
      await db.pendingSignup.update({
        where: { id: pendingRecord.id },
        data: { emailOtpHash: null },
      });
      return NextResponse.json(
        { success: false, error: "Too many incorrect attempts. This code is now invalid. Please request a new code." },
        { status: 400 }
      );
    }

    // 6. OTP 5-minute expiry check
    const otpLifetimeMs = 5 * 60 * 1000;
    const otpAgeMs = Date.now() - new Date(pendingRecord.otpSentAt).getTime();
    if (otpAgeMs > otpLifetimeMs) {
      await db.pendingSignup.update({
        where: { id: pendingRecord.id },
        data: { emailOtpHash: null },
      });
      return NextResponse.json(
        { success: false, error: "Verification code has expired. Please request a new code." },
        { status: 400 }
      );
    }

    // 7. Verify the OTP against bcrypt hash
    const isApproved = await bcrypt.compare(cleanOtp, pendingRecord.emailOtpHash);

    if (!isApproved) {
      const nextAttempts = pendingRecord.attempts + 1;
      await db.pendingSignup.update({
        where: { id: pendingRecord.id },
        data: {
          attempts: nextAttempts,
          emailOtpHash: nextAttempts >= 5 ? null : pendingRecord.emailOtpHash,
        },
      });

      const remaining = Math.max(0, 5 - nextAttempts);
      return NextResponse.json(
        {
          success: false,
          error: "Incorrect verification code. Please check and try again.",
          attemptsRemaining: remaining,
        },
        { status: 400 }
      );
    }

    // 8. On Success: set emailVerified = true, invalidate emailOtpHash, reset attempts
    // DO NOT CREATE USER RECORD YET
    const updated = await db.pendingSignup.update({
      where: { id: pendingRecord.id },
      data: {
        emailVerified: true,
        emailOtpHash: null, // Invalidate so it cannot be replayed
        attempts: 0,
      },
    });

    return NextResponse.json({
      success: true,
      message: "Email address verified successfully.",
      pendingSignupId: updated.id,
      emailVerified: true,
      mobileVerified: updated.mobileVerified,
    });
  } catch (error) {
    console.error("[POST /api/auth/signup/verify-email-otp Error]:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
