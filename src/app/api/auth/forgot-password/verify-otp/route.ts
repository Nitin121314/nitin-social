import { NextResponse } from "next/server";
import { db } from "@/server/db/prisma";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { normalizeToE164, checkTwilioVerification } from "@/lib/otp-service";
import { isDevOtpMode } from "@/lib/env";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { identifier, otp } = body;

    if (!identifier || typeof identifier !== "string") {
      return NextResponse.json({ error: "Sorry, invalid OTP." }, { status: 400 });
    }

    const normalizedIdentifier = String(identifier).trim().replace(/\s/g, "");

    // Enforce EXACTLY 4 digits
    if (!otp || typeof otp !== "string" || otp.length !== 4 || !/^\d{4}$/.test(otp)) {
      return NextResponse.json({ error: "Sorry, invalid OTP." }, { status: 400 });
    }

    // Server-side rate limit: 5 verify attempts per account per 15 minutes
    const { hashIdentifier, checkRateLimit, clearRateLimit } = await import("@/lib/rate-limit");
    const hashedId = hashIdentifier(normalizedIdentifier.toLowerCase());
    
    // Check if blocked without incrementing
    const accountLimit = await checkRateLimit("verify_otp_account", hashedId, 5, 1000 * 60 * 15, false);
    if (!accountLimit.success) {
      return NextResponse.json(
        { error: "Too many attempts. Please request a new code." },
        { status: 429 }
      );
    }

    const lowerIdentifier = normalizedIdentifier.toLowerCase();

    // Lookup user
    const user = await db.user.findFirst({
      where: {
        OR: [
          { mobileNumber: normalizedIdentifier },
          { email: { equals: lowerIdentifier, mode: "insensitive" } },
          { username: normalizedIdentifier },
        ],
      },
      select: { id: true, mobileNumber: true },
    });

    if (!user) {
      // Increment limit securely without revealing account non-existence
      await checkRateLimit("verify_otp_account", hashedId, 5, 1000 * 60 * 15, true);
      return NextResponse.json({ error: "Sorry, invalid OTP." }, { status: 400 });
    }

    // Find latest active reset session for this user
    const resetSession = await db.passwordReset.findFirst({
      where: {
        userId: user.id,
        used: false,
      },
      orderBy: { createdAt: "desc" },
    });

    if (!resetSession) {
      return NextResponse.json(
        { error: "This code has expired. Please request a new code." },
        { status: 400 }
      );
    }

    // Enforce maximum 5 verification attempts in DB
    if (resetSession.attempts >= 5) {
      await db.passwordReset.update({
        where: { id: resetSession.id },
        data: { used: true },
      });
      return NextResponse.json(
        { error: "Too many attempts. Please request a new code." },
        { status: 400 }
      );
    }

    // Check expiration (5 minutes)
    if (new Date() > resetSession.expiresAt) {
      await db.passwordReset.update({
        where: { id: resetSession.id },
        data: { used: true },
      });
      return NextResponse.json(
        { error: "This code has expired. Please request a new code." },
        { status: 400 }
      );
    }

    let isApproved = false;

    if (resetSession.otpHash !== "TWILIO_VERIFY") {
      // Email OTP (dev/production) and Dev SMS OTP: verify hashed OTP via bcrypt
      isApproved = await bcrypt.compare(otp, resetSession.otpHash);
    } else if (!isDevOtpMode() && user.mobileNumber) {
      // PRODUCTION / TWILIO VERIFY MODE: Verify via Twilio Verify API v2
      const e164Phone = normalizeToE164(user.mobileNumber);
      try {
        const verifyStatus = await checkTwilioVerification(e164Phone, otp);
        isApproved = verifyStatus === "approved";
      } catch (error: unknown) {
        console.error(
          "[Twilio Verify Check Error]:",
          error instanceof Error ? error.message : "Verification check failed"
        );
        isApproved = false;
      }
    }

    if (!isApproved) {
      // Increment memory limit
      await checkRateLimit("verify_otp_account", hashedId, 5, 1000 * 60 * 15, true);
      // Increment DB limit
      await db.passwordReset.update({
        where: { id: resetSession.id },
        data: { attempts: resetSession.attempts + 1 },
      });
      return NextResponse.json({ error: "Sorry, invalid OTP." }, { status: 400 });
    }

    // OTP Verified! Clear memory limit block
    await clearRateLimit("verify_otp_account", hashedId);

    // Generate a cryptographically secure one-time reset token
    const resetToken = crypto.randomBytes(32).toString("hex");

    await db.passwordReset.update({
      where: { id: resetSession.id },
      data: {
        used: true,
        resetToken,
      },
    });

    return NextResponse.json({ success: true, resetToken });
  } catch (error) {
    console.error("[OTP Verify API Error]:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
