import { NextResponse } from "next/server";
import { db } from "@/server/db/prisma";
import bcrypt from "bcryptjs";

// Password must be at least 8 chars, contain 1 letter and 1 number
function isPasswordStrong(password: string): boolean {
  return (
    password.length >= 8 &&
    /[a-zA-Z]/.test(password) &&
    /[0-9]/.test(password)
  );
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { resetToken, newPassword } = body;

    if (!resetToken || typeof resetToken !== "string" || !newPassword) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    if (!isPasswordStrong(newPassword)) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters and contain a letter and a number." },
        { status: 400 }
      );
    }

    // Find the reset session by its unique token.
    // This record was marked used=true at the OTP step, but still has the resetToken stored.
    const resetSession = await db.passwordReset.findUnique({
      where: { resetToken },
    });

    if (!resetSession) {
      return NextResponse.json(
        { error: "Invalid or expired reset session. Please start over." },
        { status: 400 }
      );
    }

    // Enforce a 15-minute window from when the session was created.
    // (The OTP phase takes up to 10 min, then 15 min for password reset = reasonable overall window)
    const sessionAge = Date.now() - new Date(resetSession.createdAt).getTime();
    if (sessionAge > 25 * 60 * 1000) {
      // Clean up expired session
      await db.passwordReset.deleteMany({ where: { userId: resetSession.userId } });
      return NextResponse.json(
        { error: "Reset session expired. Please start over." },
        { status: 400 }
      );
    }

    // Hash the new password using bcryptjs (same mechanism as the existing login system)
    const hashedPassword = await bcrypt.hash(newPassword, 12);

    // Update the user's password
    await db.user.update({
      where: { id: resetSession.userId },
      data: { password: hashedPassword },
    });

    // Invalidate ALL reset sessions for this user after successful reset
    await db.passwordReset.deleteMany({
      where: { userId: resetSession.userId },
    });

    // Invalidate existing next-auth sessions so old sessions cannot be reused
    await db.session.deleteMany({
      where: { userId: resetSession.userId },
    });

    return NextResponse.json({ success: true, message: "Password updated successfully." });
  } catch (error) {
    console.error("[reset-password] Error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
