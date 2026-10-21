import { NextResponse } from "next/server";
import { completeSignup } from "@/lib/signup-service";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

/**
 * /api/auth/register compatibility route.
 * Strictly enforces OTP verification: direct unverified account creation is disabled.
 * Requests must supply a verified `pendingSignupId` to activate the account.
 */
export async function POST(req: Request) {
  try {
    // 1. IP Rate Limiting
    const ip = getClientIp(req);
    const rateLimit = await checkRateLimit("register_ip", ip, 5, 60 * 60 * 1000);
    if (!rateLimit.success) {
      return NextResponse.json(
        { success: false, error: "Too many registration attempts. Please try again later." },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const { pendingSignupId, imageDataUrl } = body;

    // 2. Reject unverified direct registration attempts
    if (!pendingSignupId || typeof pendingSignupId !== "string") {
      return NextResponse.json(
        {
          success: false,
          error: "Direct registration without OTP verification is disabled. Please complete mobile OTP verification first.",
          requiresOtp: true,
          field: "mobile",
        },
        { status: 403 }
      );
    }

    // 3. Delegate to single authoritative activation transaction
    const result = await completeSignup(pendingSignupId, imageDataUrl);

    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          error: result.error,
          field: result.field,
          requiresMobileVerification: result.requiresMobileVerification,
          requiresEmailVerification: result.requiresEmailVerification,
        },
        { status: result.status }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Account created and activated successfully.",
        user: result.user,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[POST /api/auth/register Error]:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
