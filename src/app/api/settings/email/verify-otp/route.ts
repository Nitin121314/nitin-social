import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import bcrypt from "bcryptjs";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { checkRateLimit, clearRateLimit } from "@/lib/rate-limit";
import {
  getSettingsEmailIdentifier,
  parseSettingsEmailChallenge,
  serializeSettingsEmailChallenge,
  SETTINGS_EMAIL_MAX_ATTEMPTS,
  SETTINGS_EMAIL_OTP_TTL_MS,
} from "@/lib/settings-email";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ success: false, error: "Invalid request body." }, { status: 400 });
    }

    const { otp } = body as { otp?: unknown };
    const cleanOtp = typeof otp === "string" ? otp.trim() : "";
    if (!/^\d{6}$/.test(cleanOtp)) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid 6-digit verification code." },
        { status: 400 }
      );
    }

    const verifyLimit = await checkRateLimit("settings_email_verify_user", userId, 10, 15 * 60 * 1000);
    if (!verifyLimit.success) {
      return NextResponse.json(
        { success: false, error: "Too many verification attempts. Please try again later." },
        { status: 429 }
      );
    }

    const identifier = getSettingsEmailIdentifier(userId);
    const record = await db.verificationToken.findFirst({
      where: { identifier },
      orderBy: { expires: "desc" },
    });

    if (!record) {
      return NextResponse.json(
        { success: false, error: "No active verification code found. Please request a new code." },
        { status: 400 }
      );
    }

    const challenge = parseSettingsEmailChallenge(record.token);
    if (!challenge) {
      await db.verificationToken.deleteMany({
        where: { identifier, token: record.token },
      });
      return NextResponse.json(
        { success: false, error: "Verification session is invalid. Please request a new code." },
        { status: 400 }
      );
    }

    const otpAgeMs = Date.now() - challenge.sentAt;
    if (new Date() > record.expires || otpAgeMs > SETTINGS_EMAIL_OTP_TTL_MS) {
      await db.verificationToken.deleteMany({
        where: { identifier, token: record.token },
      });
      return NextResponse.json(
        { success: false, error: "Verification code has expired. Please request a new code." },
        { status: 400 }
      );
    }

    if (challenge.attempts >= SETTINGS_EMAIL_MAX_ATTEMPTS) {
      await db.verificationToken.deleteMany({
        where: { identifier, token: record.token },
      });
      return NextResponse.json(
        { success: false, error: "Too many incorrect attempts. Please request a new code." },
        { status: 400 }
      );
    }

    const isApproved = await bcrypt.compare(cleanOtp, challenge.otpHash);

    if (!isApproved) {
      const nextAttempts = challenge.attempts + 1;

      if (nextAttempts >= SETTINGS_EMAIL_MAX_ATTEMPTS) {
        await db.verificationToken.deleteMany({
          where: { identifier, token: record.token },
        });
        return NextResponse.json(
          {
            success: false,
            error: "Too many incorrect attempts. This code is now invalid. Please request a new code.",
            attemptsRemaining: 0,
          },
          { status: 400 }
        );
      }

      const nextToken = serializeSettingsEmailChallenge({
        ...challenge,
        attempts: nextAttempts,
      });

      const updated = await db.verificationToken.updateMany({
        where: { identifier, token: record.token },
        data: { token: nextToken },
      });

      if (updated.count === 0) {
        return NextResponse.json(
          {
            success: false,
            error: "Verification code is no longer valid. Please request a new code.",
          },
          { status: 400 }
        );
      }

      return NextResponse.json(
        {
          success: false,
          error: "Incorrect verification code. Please check and try again.",
          attemptsRemaining: Math.max(0, SETTINGS_EMAIL_MAX_ATTEMPTS - nextAttempts),
        },
        { status: 400 }
      );
    }

    // Consume the exact token and save User.email + User.emailVerified atomically
    try {
      await db.$transaction(async (tx) => {
        const consumed = await tx.verificationToken.deleteMany({
          where: { identifier, token: record.token },
        });
        if (consumed.count !== 1) {
          throw new Error("TOKEN_ALREADY_CONSUMED");
        }

        const existingOwner = await tx.user.findFirst({
          where: {
            email: { equals: challenge.email, mode: "insensitive" },
            NOT: { id: userId },
          },
          select: { id: true },
        });
        if (existingOwner) {
          throw new Error("EMAIL_TAKEN");
        }

        await tx.user.update({
          where: { id: userId },
          data: {
            email: challenge.email,
            emailVerified: new Date(),
          },
        });
      });
    } catch (txError: unknown) {
      if (txError instanceof Error && txError.message === "TOKEN_ALREADY_CONSUMED") {
        return NextResponse.json(
          { success: false, error: "Verification code has already been used or expired. Please request a new code." },
          { status: 400 }
        );
      }

      const prismaCode = (txError as { code?: string } | null)?.code;
      if ((txError instanceof Error && txError.message === "EMAIL_TAKEN") || prismaCode === "P2002") {
        return NextResponse.json(
          { success: false, error: "This email address is already associated with another account." },
          { status: 409 }
        );
      }

      throw txError;
    }

    await clearRateLimit("settings_email_verify_user", userId);

    return NextResponse.json({
      success: true,
      message: "Email address verified and saved.",
      email: challenge.email,
      emailVerified: true,
    });
  } catch (error) {
    console.error("[POST /api/settings/email/verify-otp Error]:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
