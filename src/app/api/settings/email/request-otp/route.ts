import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import bcrypt from "bcryptjs";
import { authOptions } from "@/lib/auth";
import { db } from "@/server/db/prisma";
import { generateRandom6DigitOtp } from "@/lib/otp-service";
import { sendEmailVerificationOtp } from "@/lib/email-service";
import { checkRateLimit, hashIdentifier, getClientIp } from "@/lib/rate-limit";
import {
  buildSettingsEmailChallengeToken,
  getSettingsEmailIdentifier,
  parseSettingsEmailChallenge,
  SETTINGS_EMAIL_OTP_TTL_MS,
  SETTINGS_EMAIL_RESEND_COOLDOWN_SECONDS,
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

    const { email, currentPassword } = body as { email?: unknown; currentPassword?: unknown };
    if (typeof email !== "string" || !email.trim()) {
      return NextResponse.json(
        { success: false, error: "Email address is required.", field: "email" },
        { status: 400 }
      );
    }

    const emailClean = email.trim().toLowerCase();
    if (emailClean.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailClean)) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid email address.", field: "email" },
        { status: 422 }
      );
    }

    // Rate limiting before password verification or email uniqueness lookup: 5/IP/hr, 5/user/hr
    const ip = getClientIp(req);
    const ipLimit = await checkRateLimit("settings_email_ip", ip, 5, 60 * 60 * 1000);
    if (!ipLimit.success) {
      return NextResponse.json(
        { success: false, error: "Too many attempts from this network. Please try again later." },
        { status: 429 }
      );
    }

    const userLimit = await checkRateLimit("settings_email_user", userId, 5, 60 * 60 * 1000);
    if (!userLimit.success) {
      return NextResponse.json(
        { success: false, error: "Too many email verification requests. Please try again later." },
        { status: 429 }
      );
    }

    const user = await db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        emailVerified: true,
        password: true,
      },
    });

    if (!user) {
      return NextResponse.json({ success: false, error: "User not found." }, { status: 404 });
    }

    const hasVerifiedEmail = Boolean(user.email && user.emailVerified);
    if (hasVerifiedEmail && user.email!.toLowerCase() === emailClean) {
      return NextResponse.json(
        {
          success: false,
          error: "This email address is already verified on your account.",
          field: "email",
        },
        { status: 400 }
      );
    }

    if (hasVerifiedEmail) {
      if (typeof currentPassword !== "string" || !currentPassword) {
        return NextResponse.json(
          {
            success: false,
            error: "Current password is required to change your verified email.",
            field: "currentPassword",
          },
          { status: 400 }
        );
      }

      if (!user.password) {
        return NextResponse.json(
          { success: false, error: "Cannot verify password for this account." },
          { status: 400 }
        );
      }

      const passwordValid = await bcrypt.compare(currentPassword, user.password);
      if (!passwordValid) {
        return NextResponse.json(
          {
            success: false,
            error: "Current password is incorrect.",
            field: "currentPassword",
          },
          { status: 403 }
        );
      }
    }

    // Check case-insensitive email uniqueness before sending OTP
    const existingOwner = await db.user.findFirst({
      where: {
        email: { equals: emailClean, mode: "insensitive" },
        NOT: { id: userId },
      },
      select: { id: true },
    });

    if (existingOwner) {
      return NextResponse.json(
        {
          success: false,
          error: "This email address is already associated with another account.",
          field: "email",
        },
        { status: 409 }
      );
    }

    // Per-target-email rate limit: 3/email/hr before cooldown/send
    const hashedEmail = hashIdentifier(emailClean);
    const emailLimit = await checkRateLimit("settings_email_addr", hashedEmail, 3, 60 * 60 * 1000);
    if (!emailLimit.success) {
      return NextResponse.json(
        { success: false, error: "Too many verification requests for this email address. Please try again later." },
        { status: 429 }
      );
    }

    // Persistent 60-second resend cooldown check
    const identifier = getSettingsEmailIdentifier(userId);
    const existingToken = await db.verificationToken.findFirst({
      where: { identifier },
      orderBy: { expires: "desc" },
    });

    if (existingToken) {
      const existingChallenge = parseSettingsEmailChallenge(existingToken.token);
      if (existingChallenge) {
        const secondsSinceLast = (Date.now() - existingChallenge.sentAt) / 1000;
        if (secondsSinceLast < SETTINGS_EMAIL_RESEND_COOLDOWN_SECONDS) {
          const remaining = Math.ceil(SETTINGS_EMAIL_RESEND_COOLDOWN_SECONDS - secondsSinceLast);
          return NextResponse.json(
            {
              success: false,
              error: `Please wait ${remaining} seconds before requesting a new code.`,
              retryAfter: remaining,
            },
            { status: 429 }
          );
        }
      }
    }

    // Generate and hash 6-digit OTP before email delivery
    const otp = generateRandom6DigitOtp();
    const otpHash = await bcrypt.hash(otp, 10);

    // Send email BEFORE persisting VerificationToken so failed delivery cannot cause false cooldown
    try {
      await sendEmailVerificationOtp(emailClean, otp);
    } catch (emailError: unknown) {
      const errorMessage = emailError instanceof Error ? emailError.message : "Failed to deliver email";
      console.error("[Settings Email OTP Dispatch Error]:", errorMessage);
      return NextResponse.json(
        { success: false, error: "Failed to send verification email. Please try again." },
        { status: 500 }
      );
    }

    const nowMs = Date.now();
    const expires = new Date(nowMs + SETTINGS_EMAIL_OTP_TTL_MS);
    const tokenPayload = buildSettingsEmailChallengeToken(emailClean, otpHash, nowMs);

    await db.$transaction([
      db.verificationToken.deleteMany({ where: { identifier } }),
      db.verificationToken.create({
        data: {
          identifier,
          token: tokenPayload,
          expires,
        },
      }),
    ]);

    return NextResponse.json({
      success: true,
      message: "Verification code sent to your email address.",
      expiresInSeconds: Math.floor(SETTINGS_EMAIL_OTP_TTL_MS / 1000),
      resendCooldownSeconds: SETTINGS_EMAIL_RESEND_COOLDOWN_SECONDS,
    });
  } catch (error) {
    console.error("[POST /api/settings/email/request-otp Error]:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
