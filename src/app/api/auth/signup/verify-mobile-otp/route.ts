import { NextResponse } from "next/server";
import { db } from "@/server/db/prisma";
import bcrypt from "bcryptjs";
import {
  checkMessageCentralVerification,
  extractMessageCentralVerificationId,
  isExternalOtpHash,
  normalizeToE164,
} from "@/lib/otp-service";
import { isDevOtpMode } from "@/lib/env";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { pendingSignupId, mobile, otp } = body;

    // 1. Input presence validation
    if ((!pendingSignupId && !mobile) || !otp) {
      return NextResponse.json(
        { success: false, error: "Missing required parameters: pendingSignupId (or mobile) and otp are required." },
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
    let pendingRecord = null;
    if (pendingSignupId) {
      pendingRecord = await db.pendingSignup.findUnique({
        where: { id: String(pendingSignupId) },
      });
    } else if (mobile) {
      const e164 = normalizeToE164(String(mobile).trim());
      pendingRecord = await db.pendingSignup.findUnique({
        where: { mobileNumber: e164 },
      });
    }

    if (!pendingRecord) {
      return NextResponse.json(
        { success: false, error: "Registration session not found. Please start signup again." },
        { status: 404 }
      );
    }

    // 3. Overall registration session expiration (e.g. 30 minutes)
    if (new Date() > pendingRecord.expiresAt) {
      return NextResponse.json(
        { success: false, error: "Registration session has expired. Please start signup again." },
        { status: 400 }
      );
    }

    // 4. Check if OTP is still active
    if (!pendingRecord.mobileOtpHash) {
      return NextResponse.json(
        { success: false, error: "No active verification code found or code already used. Please request a new code." },
        { status: 400 }
      );
    }

    // 5. Max 5 attempts check
    if (pendingRecord.attempts >= 5) {
      // Invalidate the expired/exhausted OTP hash
      await db.pendingSignup.update({
        where: { id: pendingRecord.id },
        data: { mobileOtpHash: null },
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
        data: { mobileOtpHash: null },
      });
      return NextResponse.json(
        { success: false, error: "Verification code has expired. Please request a new code." },
        { status: 400 }
      );
    }

    // 7. Verify the OTP
    let isApproved = false;
    const mcVerificationId = extractMessageCentralVerificationId(pendingRecord.mobileOtpHash);

    if (isDevOtpMode()) {
      if (!isExternalOtpHash(pendingRecord.mobileOtpHash)) {
        isApproved = await bcrypt.compare(cleanOtp, pendingRecord.mobileOtpHash);
      }
    } else if (mcVerificationId) {
      try {
        isApproved = await checkMessageCentralVerification(mcVerificationId, cleanOtp);
      } catch (mcErr: unknown) {
        const errorMessage = mcErr instanceof Error ? mcErr.message : "Verification check failed";
        console.error("[MessageCentral Verify Check Error]:", errorMessage);
        isApproved = false;
      }
    } else if (!isExternalOtpHash(pendingRecord.mobileOtpHash)) {
      isApproved = await bcrypt.compare(cleanOtp, pendingRecord.mobileOtpHash);
    }

    if (!isApproved) {
      const nextAttempts = pendingRecord.attempts + 1;
      await db.pendingSignup.update({
        where: { id: pendingRecord.id },
        data: {
          attempts: nextAttempts,
          mobileOtpHash: nextAttempts >= 5 ? null : pendingRecord.mobileOtpHash,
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

    // 8. On Success: set mobileVerified = true, invalidate mobileOtpHash, reset attempts
    // DO NOT CREATE USER RECORD YET (handled in final activation step)
    const updated = await db.pendingSignup.update({
      where: { id: pendingRecord.id },
      data: {
        mobileVerified: true,
        mobileOtpHash: null, // Invalidate so it cannot be reused/replayed
        attempts: 0,
      },
    });

    return NextResponse.json({
      success: true,
      message: "Mobile number verified successfully.",
      pendingSignupId: updated.id,
      mobileVerified: true,
      requiresEmailVerification: !!updated.email && !updated.emailVerified,
    });
  } catch (error) {
    console.error("[POST /api/auth/signup/verify-mobile-otp Error]:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
