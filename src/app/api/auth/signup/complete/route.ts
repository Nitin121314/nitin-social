import { NextResponse } from "next/server";
import { completeSignup } from "@/lib/signup-service";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { pendingSignupId, imageDataUrl } = body;

    if (!pendingSignupId || typeof pendingSignupId !== "string") {
      return NextResponse.json(
        { success: false, error: "Missing required parameter: pendingSignupId." },
        { status: 400 }
      );
    }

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
    console.error("[POST /api/auth/signup/complete Error]:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
