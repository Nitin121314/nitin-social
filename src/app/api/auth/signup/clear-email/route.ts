import { NextResponse } from "next/server";
import { db } from "@/server/db/prisma";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { pendingSignupId } = body;

    if (!pendingSignupId || typeof pendingSignupId !== "string") {
      return NextResponse.json(
        { success: false, error: "Missing required parameter: pendingSignupId." },
        { status: 400 }
      );
    }

    const pendingRecord = await db.pendingSignup.findUnique({
      where: { id: pendingSignupId },
      select: { id: true },
    });

    if (pendingRecord) {
      await db.pendingSignup.update({
        where: { id: pendingSignupId },
        data: {
          email: null,
          emailOtpHash: null,
          emailVerified: false,
        },
      });
    }

    return NextResponse.json({ success: true, message: "Email cleared." });
  } catch (error) {
    console.error("[clear-email Error]:", error);
    return NextResponse.json({ success: false, error: "Internal server error" }, { status: 500 });
  }
}
