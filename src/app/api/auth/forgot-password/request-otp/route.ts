import { NextResponse } from "next/server";
import { db } from "@/server/db/prisma";
import bcrypt from "bcryptjs";
import { normalizeToE164, sendTwilioVerification, generateRandom4DigitOtp } from "@/lib/otp-service";
import { checkRateLimit } from "@/lib/rate-limit";
import { isDevOtpMode } from "@/lib/env";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { identifier } = body;

    if (!identifier || typeof identifier !== "string" || !identifier.trim()) {
      return NextResponse.json({ error: "Missing identifier" }, { status: 400 });
    }

    const normalizedIdentifier = String(identifier).trim().replace(/\s/g, "");

    // Rate Limiting (Server-side)
    const { hashIdentifier, getClientIp } = await import("@/lib/rate-limit");
    const ip = getClientIp(request);
    const hashedId = hashIdentifier(normalizedIdentifier.toLowerCase());

    const ipLimit = await checkRateLimit("otp_req_ip", ip, 5, 1000 * 60 * 60);
    if (!ipLimit.success) {
      return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
    }

    const accLimit = await checkRateLimit("otp_req_account", hashedId, 3, 1000 * 60 * 60);
    if (!accLimit.success) {
      return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
    }

    // Lookup user by mobileNumber, email, or username
    const user = await db.user.findFirst({
      where: {
        OR: [
          { mobileNumber: normalizedIdentifier },
          { email: normalizedIdentifier },
          { username: normalizedIdentifier },
        ],
      },
      select: { id: true, mobileNumber: true },
    });

    // Generic response to prevent account enumeration
    const genericResponse = NextResponse.json({
      message: "If an account exists for these details, we will send a verification code.",
    });

    if (!user || !user.mobileNumber) {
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

    // Normalize phone number to E.164 (+91XXXXXXXXXX)
    const e164Phone = normalizeToE164(user.mobileNumber);
    const masked = "******" + e164Phone.slice(-4);

    // Invalidate prior unused reset sessions for this user
    await db.passwordReset.updateMany({
      where: { userId: user.id, used: false },
      data: { used: true },
    });

    // 5-minute OTP expiry window
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    if (isDevOtpMode()) {
      // SAFE DEVELOPMENT MODE:
      // 1. Generate random 4-digit OTP (never fixed like 1234)
      const devOtp = generateRandom4DigitOtp();

      // 2. Hash OTP before saving to database
      const otpHash = await bcrypt.hash(devOtp, 10);

      // 3. Save hashed OTP session
      await db.passwordReset.create({
        data: {
          userId: user.id,
          otpHash,
          expiresAt,
          attempts: 0,
        },
      });

      // 4. Output ONLY the OTP to the server terminal for local developer testing
      console.log(`[DEV OTP] Forgot Password OTP generated for development testing: ${devOtp}`);
    } else {
      // PRODUCTION / TWILIO VERIFY MODE:
      await db.passwordReset.create({
        data: {
          userId: user.id,
          otpHash: "TWILIO_VERIFY",
          expiresAt,
          attempts: 0,
        },
      });

      try {
        await sendTwilioVerification(e164Phone);
      } catch (error: any) {
        console.error("[Twilio Verify Error]:", error?.message || "Failed to trigger verification");
        return NextResponse.json(
          { error: "Failed to send verification SMS. Please check your service configuration." },
          { status: 500 }
        );
      }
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
