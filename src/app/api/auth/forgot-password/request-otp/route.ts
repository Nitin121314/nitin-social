import { NextResponse } from "next/server";
import { db } from "@/server/db/prisma";
import bcrypt from "bcryptjs";
import {
  normalizeToE164,
  sendMessageCentralVerification,
  formatMessageCentralVerificationHash,
  generateRandom4DigitOtp,
} from "@/lib/otp-service";
import { sendPasswordResetOtpEmail } from "@/lib/email-service";
import { checkRateLimit } from "@/lib/rate-limit";
import { isDevOtpMode } from "@/lib/env";

async function persistPasswordResetSession(userId: string, otpHash: string, expiresAt: Date) {
  await db.$transaction([
    db.passwordReset.updateMany({
      where: { userId, used: false },
      data: { used: true },
    }),
    db.passwordReset.create({
      data: {
        userId,
        otpHash,
        expiresAt,
        attempts: 0,
      },
    }),
  ]);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { identifier } = body;

    if (!identifier || typeof identifier !== "string" || !identifier.trim()) {
      return NextResponse.json({ error: "Missing identifier" }, { status: 400 });
    }

    const normalizedIdentifier = String(identifier).trim().replace(/\s/g, "");
    const lowerIdentifier = normalizedIdentifier.toLowerCase();
    const isEmailIdentifier = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedIdentifier);

    // Rate Limiting (Server-side)
    const { hashIdentifier, getClientIp } = await import("@/lib/rate-limit");
    const ip = getClientIp(request);
    const hashedId = hashIdentifier(lowerIdentifier);

    const ipLimit = await checkRateLimit("otp_req_ip", ip, 5, 1000 * 60 * 60);
    if (!ipLimit.success) {
      return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
    }

    const accLimit = await checkRateLimit("otp_req_account", hashedId, 3, 1000 * 60 * 60);
    if (!accLimit.success) {
      return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
    }

    // Lookup user by mobileNumber, case-insensitive email, or username
    const user = await db.user.findFirst({
      where: {
        OR: [
          { mobileNumber: normalizedIdentifier },
          { email: { equals: lowerIdentifier, mode: "insensitive" } },
          { username: normalizedIdentifier },
        ],
      },
      select: {
        id: true,
        mobileNumber: true,
        email: true,
        emailVerified: true,
      },
    });

    // Generic response to prevent account enumeration
    const genericResponse = NextResponse.json({
      message: "If an account exists for these details, we will send a verification code.",
    });

    const hasVerifiedMatchingEmail =
      isEmailIdentifier &&
      Boolean(user?.email && user.emailVerified && user.email.toLowerCase() === lowerIdentifier);

    const shouldSendEmailOtp = hasVerifiedMatchingEmail;
    const shouldSendSmsOtp = !shouldSendEmailOtp && Boolean(user?.mobileNumber);

    if (!user || (!shouldSendEmailOtp && !shouldSendSmsOtp)) {
      return genericResponse;
    }

    // Enforce 60-second resend cooldown per user
    const recentSession = await db.passwordReset.findFirst({
      where: {
        userId: user.id,
        used: false,
      },
      orderBy: { createdAt: "desc" },
    });

    if (recentSession) {
      const secondsSinceLast = (Date.now() - new Date(recentSession.createdAt).getTime()) / 1000;
      if (secondsSinceLast < 60) {
        return NextResponse.json(
          { error: `Please wait ${Math.ceil(60 - secondsSinceLast)} seconds before requesting a new code.` },
          { status: 429 }
        );
      }
    }

    // 5-minute OTP expiry window
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    if (shouldSendEmailOtp && user.email) {
      const emailOtp = generateRandom4DigitOtp();
      const otpHash = await bcrypt.hash(emailOtp, 10);

      try {
        await sendPasswordResetOtpEmail(user.email, emailOtp);
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : "Failed to deliver password reset email";
        console.error("[Forgot Password Email Error]:", errorMessage);
        return NextResponse.json(
          { error: "Failed to send verification email. Please try again." },
          { status: 500 }
        );
      }

      await persistPasswordResetSession(user.id, otpHash, expiresAt);
    } else if (isDevOtpMode()) {
      // SAFE DEVELOPMENT MODE:
      // 1. Generate random 4-digit OTP (never fixed like 1234)
      const devOtp = generateRandom4DigitOtp();

      // 2. Hash OTP before saving to database
      const otpHash = await bcrypt.hash(devOtp, 10);

      // 3. Save hashed OTP session
      await persistPasswordResetSession(user.id, otpHash, expiresAt);

      // 4. Output ONLY the OTP to the server terminal for local developer testing
      console.log(`[DEV OTP] Forgot Password OTP generated for development testing: ${devOtp}`);
    } else {
      // PRODUCTION / MESSAGECENTRAL VERIFYNOW MODE:
      const e164Phone = normalizeToE164(user.mobileNumber!);

      let verificationId: string;
      try {
        verificationId = await sendMessageCentralVerification(e164Phone, 4);
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : "Failed to trigger verification";
        console.error("[MessageCentral Verify Error]:", errorMessage);
        return NextResponse.json(
          { error: "Failed to send verification SMS. Please check your service configuration." },
          { status: 500 }
        );
      }

      await persistPasswordResetSession(
        user.id,
        formatMessageCentralVerificationHash(verificationId),
        expiresAt
      );
    }

    return genericResponse;
  } catch (error) {
    console.error("[request-otp] Internal Error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
