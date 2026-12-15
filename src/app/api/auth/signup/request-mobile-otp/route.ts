import { NextResponse } from "next/server";
import { db } from "@/server/db/prisma";
import bcrypt from "bcryptjs";
import {
  normalizeToE164,
  generateRandom6DigitOtp,
  sendMessageCentralVerification,
  formatMessageCentralVerificationHash,
} from "@/lib/otp-service";
import { checkRateLimit, hashIdentifier, getClientIp } from "@/lib/rate-limit";
import { isDevOtpMode } from "@/lib/env";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { mobile, name, username, password, dob, email, image } = body;

    // 1. Required field validation: mobile is mandatory for initial OTP request
    if (!mobile) {
      return NextResponse.json(
        { success: false, error: "Mobile number is required.", field: "mobile" },
        { status: 400 }
      );
    }

    // 2. Format validation
    const mobileClean = String(mobile).trim().replace(/\s/g, "");
    const mobileRegex = /^(\+|00)?[1-9]\d{6,14}$/;
    if (!mobileRegex.test(mobileClean)) {
      return NextResponse.json(
        { success: false, error: "Invalid mobile number. Please enter a valid number (7–15 digits, optional country code).", field: "mobile" },
        { status: 422 }
      );
    }
    const e164Phone = normalizeToE164(mobileClean);

    let usernameClean: string | null = null;
    if (username) {
      usernameClean = String(username).trim().toLowerCase();
      const usernameRegex = /^[a-z0-9._]{3,30}$/;
      if (!usernameRegex.test(usernameClean)) {
        return NextResponse.json(
          { success: false, error: "Username must be 3–30 characters: letters, numbers, dots, or underscores only.", field: "username" },
          { status: 422 }
        );
      }
    }

    let emailClean: string | null = null;
    if (email) {
      emailClean = String(email).trim().toLowerCase();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(emailClean)) {
        return NextResponse.json(
          { success: false, error: "Invalid email format.", field: "email" },
          { status: 422 }
        );
      }
    }

    if (password) {
      if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
        return NextResponse.json(
          { success: false, error: "Password must be at least 8 characters long and contain both letters and numbers.", field: "password" },
          { status: 422 }
        );
      }
    }

    // 3. Uniqueness checks against existing User records
    const existingUserMobile = await db.user.findFirst({
      where: {
        OR: [
          { mobileNumber: e164Phone },
          { mobileNumber: mobileClean },
        ],
      },
      select: { id: true },
    });
    if (existingUserMobile) {
      return NextResponse.json(
        { success: false, error: "An account with this mobile number already exists. Please log in.", field: "mobile" },
        { status: 409 }
      );
    }

    if (usernameClean) {
      const existingUserUsername = await db.user.findUnique({
        where: { username: usernameClean },
        select: { id: true },
      });
      if (existingUserUsername) {
        return NextResponse.json(
          { success: false, error: "This username is already taken. Please choose another.", field: "username" },
          { status: 409 }
        );
      }
    }

    if (emailClean) {
      const existingUserEmail = await db.user.findUnique({
        where: { email: emailClean },
        select: { id: true },
      });
      if (existingUserEmail) {
        return NextResponse.json(
          { success: false, error: "This email is already registered. Please log in.", field: "email" },
          { status: 409 }
        );
      }
    }

    // 4. Rate Limiting: 3 OTP requests / mobile / hour, 5 / IP / hour
    const ip = getClientIp(req);
    const ipLimit = await checkRateLimit("otp_signup_ip", ip, 5, 60 * 60 * 1000);
    if (!ipLimit.success) {
      return NextResponse.json(
        { success: false, error: "Too many attempts from this network. Please try again later." },
        { status: 429 }
      );
    }

    const hashedMobile = hashIdentifier(e164Phone);
    const mobileLimit = await checkRateLimit("otp_signup_mobile", hashedMobile, 3, 60 * 60 * 1000);
    if (!mobileLimit.success) {
      return NextResponse.json(
        { success: false, error: "Too many OTP requests for this mobile number. Please try again later." },
        { status: 429 }
      );
    }

    // 5. 60-second resend cooldown check on existing PendingSignup
    const existingPending = await db.pendingSignup.findUnique({
      where: { mobileNumber: e164Phone },
    });
    if (existingPending) {
      const secondsSinceLast = (Date.now() - new Date(existingPending.otpSentAt).getTime()) / 1000;
      if (secondsSinceLast < 60) {
        const remaining = Math.ceil(60 - secondsSinceLast);
        return NextResponse.json(
          { success: false, error: `Please wait ${remaining} seconds before requesting a new code.`, retryAfter: remaining },
          { status: 429 }
        );
      }
    }

    // 6. Generate/Dispatch OTP FIRST before persisting PendingSignup
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 30 * 60 * 1000); // 30-minute session expiration
    const hashedPassword = password
      ? await bcrypt.hash(password, 12)
      : (existingPending?.hashedPassword || "");

    const finalName = name ? String(name).trim() : (existingPending?.name || "");
    const finalUsername = usernameClean || existingPending?.username || `user_${Math.random().toString(36).slice(2, 10)}`;

    let mobileOtpHash: string;
    let devOtp: string | null = null;

    if (isDevOtpMode()) {
      devOtp = generateRandom6DigitOtp();
      mobileOtpHash = await bcrypt.hash(devOtp, 10);
    } else {
      try {
        const verificationId = await sendMessageCentralVerification(e164Phone, 6);
        mobileOtpHash = formatMessageCentralVerificationHash(verificationId);
      } catch (smsError: unknown) {
        const errorMessage = smsError instanceof Error ? smsError.message : "Failed to trigger SMS";
        console.error("[MessageCentral Verify Dispatch Error]:", errorMessage);
        return NextResponse.json(
          { success: false, error: "Failed to send verification SMS. Please check your number or try again later." },
          { status: 500 }
        );
      }
    }

    // 7. Upsert PendingSignup record ONLY after successful OTP preparation/dispatch
    const pendingRecord = await db.pendingSignup.upsert({
      where: { mobileNumber: e164Phone },
      update: {
        name: finalName,
        username: finalUsername,
        email: emailClean || existingPending?.email || null,
        hashedPassword,
        image: image || existingPending?.image || null,
        dateOfBirth: dob ? new Date(dob) : (existingPending?.dateOfBirth || null),
        attempts: 0,
        expiresAt,
        otpSentAt: now,
        mobileOtpHash,
        mobileVerified: false,
        emailVerified: false,
      },
      create: {
        name: finalName,
        username: finalUsername,
        mobileNumber: e164Phone,
        email: emailClean,
        hashedPassword,
        image: image || null,
        dateOfBirth: dob ? new Date(dob) : null,
        attempts: 0,
        expiresAt,
        otpSentAt: now,
        mobileOtpHash,
        mobileVerified: false,
        emailVerified: false,
      },
    });

    if (isDevOtpMode() && devOtp) {
      console.log(`[DEV OTP] Mobile Signup OTP for ${e164Phone}: ${devOtp}`);
    }

    return NextResponse.json({
      success: true,
      message: "Verification code sent to your mobile number.",
      pendingSignupId: pendingRecord.id,
      expiresInSeconds: 300,
      resendCooldownSeconds: 60,
    });
  } catch (error) {
    console.error("[POST /api/auth/signup/request-mobile-otp Error]:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
