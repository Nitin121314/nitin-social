import { NextResponse } from "next/server";
import { db } from "@/server/db/prisma";
import bcrypt from "bcryptjs";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { pendingSignupId, name, username, password, dob, image } = body;

    // 1. Validate session presence
    if (!pendingSignupId || typeof pendingSignupId !== "string") {
      return NextResponse.json(
        { success: false, error: "Missing required registration session identifier." },
        { status: 400 }
      );
    }

    // 2. Fetch PendingSignup record
    const pendingRecord = await db.pendingSignup.findUnique({
      where: { id: pendingSignupId },
    });

    if (!pendingRecord) {
      return NextResponse.json(
        { success: false, error: "Registration session not found. Please start signup again." },
        { status: 404 }
      );
    }

    // 3. Overall session expiration check
    if (new Date() > pendingRecord.expiresAt) {
      return NextResponse.json(
        { success: false, error: "Registration session has expired. Please start signup again." },
        { status: 400 }
      );
    }

    // 4. Verify mobile was verified first
    if (!pendingRecord.mobileVerified) {
      return NextResponse.json(
        { success: false, error: "Mobile number verification must be completed first." },
        { status: 403 }
      );
    }

    // 5. Validate full name
    if (!name || typeof name !== "string" || !name.trim()) {
      return NextResponse.json(
        { success: false, error: "Full name is required.", field: "name" },
        { status: 422 }
      );
    }

    // 6. Validate username
    if (!username || typeof username !== "string") {
      return NextResponse.json(
        { success: false, error: "Username is required.", field: "username" },
        { status: 422 }
      );
    }
    const usernameClean = username.trim().toLowerCase();
    const usernameRegex = /^[a-z0-9._]{3,30}$/;
    if (!usernameRegex.test(usernameClean)) {
      return NextResponse.json(
        { success: false, error: "Username must be 3–30 characters: letters, numbers, dots, or underscores only.", field: "username" },
        { status: 422 }
      );
    }

    // Check username uniqueness on active users
    const existingUser = await db.user.findUnique({
      where: { username: usernameClean },
      select: { id: true },
    });
    if (existingUser) {
      return NextResponse.json(
        { success: false, error: "This username is already taken. Please choose another.", field: "username" },
        { status: 409 }
      );
    }

    // 7. Validate password
    if (!password || typeof password !== "string") {
      return NextResponse.json(
        { success: false, error: "Password is required.", field: "password" },
        { status: 422 }
      );
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      return NextResponse.json(
        { success: false, error: "Password must be at least 8 characters long and contain both letters and numbers.", field: "password" },
        { status: 422 }
      );
    }

    // 8. Hash password securely (12 salt rounds)
    const hashedPassword = await bcrypt.hash(password, 12);

    // 9. Update PendingSignup record
    await db.pendingSignup.update({
      where: { id: pendingRecord.id },
      data: {
        name: name.trim(),
        username: usernameClean,
        hashedPassword,
        dateOfBirth: dob ? new Date(dob) : null,
        image: image || pendingRecord.image || null,
      },
    });

    return NextResponse.json({
      success: true,
      message: "Details saved successfully.",
    });
  } catch (error) {
    console.error("[POST /api/auth/signup/save-details Error]:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
