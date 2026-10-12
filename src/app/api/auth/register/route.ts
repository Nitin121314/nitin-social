import { NextResponse } from "next/server";
import { hash } from "bcryptjs";
import { db } from "@/server/db/prisma";
import { writeFile, mkdir } from "fs/promises";
import { join } from "path";
import { v4 as uuidv4 } from "uuid";
import { existsSync } from "fs";

export async function POST(req: Request) {
  try {
    const { name, username, mobile, email, password, dob, imageDataUrl } = await req.json();

    // Server-side IP Rate Limiting (Max 5 registrations per hour per IP)
    const { checkRateLimit, getClientIp } = await import("@/lib/rate-limit");
    const ip = getClientIp(req);
    const rateLimit = await checkRateLimit("register_ip", ip, 5, 60 * 60 * 1000);
    if (!rateLimit.success) {
      return NextResponse.json(
        { success: false, error: "Too many registration attempts. Please try again later." },
        { status: 429 }
      );
    }

    // ── 1. Required field presence ───────────────────────────────────
    if (!mobile || !password || !name || !username) {
      return NextResponse.json(
        { success: false, error: "Missing required fields: name, username, mobile number, and password are all required." },
        { status: 400 }
      );
    }

    // ── 2. Mobile number format validation ───────────────────────────
    // Accepts optional leading + or 00, then 7-15 digits (ITU E.164 range)
    const mobileClean = String(mobile).trim().replace(/\s/g, "");
    const mobileRegex = /^(\+|00)?[1-9]\d{6,14}$/;
    if (!mobileRegex.test(mobileClean)) {
      return NextResponse.json(
        { success: false, error: "Invalid mobile number. Please enter a valid number (7–15 digits, optional country code)." },
        { status: 422 }
      );
    }

    // ── 3. Username format validation ────────────────────────────────
    const usernameClean = String(username).trim().toLowerCase();
    const usernameRegex = /^[a-z0-9._]{3,30}$/;
    if (!usernameRegex.test(usernameClean)) {
      return NextResponse.json(
        { success: false, error: "Username must be 3–30 characters: letters, numbers, dots, or underscores only." },
        { status: 422 }
      );
    }

    //  4. Email format validation 
    let emailClean = null;
    if (email) {
      emailClean = String(email).trim().toLowerCase();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(emailClean)) {
        return NextResponse.json(
          { success: false, error: "Invalid email format." },
          { status: 422 }
        );
      }
    }

    //  5. Password strength ─────────────────────────────────────────
    if (password.length < 8) {
      return NextResponse.json(
        { success: false, error: "Password must be at least 8 characters long." },
        { status: 422 }
      );
    }
    // Must contain at least one letter and one digit
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      return NextResponse.json(
        { success: false, error: "Password must contain at least one letter and one number." },
        { status: 422 }
      );
    }

    // ── 5. Duplicate check: mobile and username separately ───────────
    const existingMobile = await db.user.findUnique({ where: { mobileNumber: mobileClean } });
    if (existingMobile) {
      return NextResponse.json(
        { success: false, error: "An account with this mobile number already exists. Please log in.", field: "mobile" },
        { status: 409 }
      );
    }

    const existingUsername = await db.user.findUnique({ where: { username: usernameClean } });
    if (existingUsername) {
      return NextResponse.json(
        { success: false, error: "This username is already taken. Please choose another.", field: "username" },
        { status: 409 }
      );
    }

    if (emailClean) {
      const existingEmail = await db.user.findUnique({ where: { email: emailClean } });
      if (existingEmail) {
        return NextResponse.json(
          { success: false, error: "This email is already registered. Please log in.", field: "email" },
          { status: 409 }
        );
      }
    }

    //  7. Securely hash the password (bcrypt, cost factor 12) 
    const hashedPassword = await hash(password, 12);

    // Handle profile image: decode base64 data URL → save to public/uploads → store URL
    let imageUrl: string | null = null;
    if (imageDataUrl && typeof imageDataUrl === "string" && imageDataUrl.startsWith("data:image/")) {
      try {
        const matches = imageDataUrl.match(/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/);
        if (matches && matches[2]) {
          const ext = matches[1] === "jpeg" ? "jpg" : matches[1];
          const buffer = Buffer.from(matches[2], "base64");
          // Guard: max 10 MB
          if (buffer.length <= 10 * 1024 * 1024) {
            const uploadsDir = join(process.cwd(), "public", "uploads");
            if (!existsSync(uploadsDir)) {
              await mkdir(uploadsDir, { recursive: true });
            }
            const filename = `${uuidv4()}.${ext}`;
            await writeFile(join(uploadsDir, filename), buffer);
            imageUrl = `/uploads/${filename}`;
          }
        }
      } catch (imgErr) {
        console.error("Image save error (non-fatal):", imgErr);
        // Registration proceeds even if image save fails
      }
    }

    const user = await db.user.create({
      data: {
        name:         String(name).trim(),
        username:     usernameClean,          // normalised lowercase
        mobileNumber: mobileClean,            // normalised, spaces stripped
        email:        emailClean,
        password:     hashedPassword,         // bcrypt hash (cost 12)
        dateOfBirth:  dob ? new Date(dob) : null,
        image:        imageUrl,               // null when skipped
      },
    });

    return NextResponse.json({ success: true, user: { id: user.id, username: user.username } });
  } catch (error: any) {
    if (error?.code === "P2002") {
      const target = error.meta?.target as string[] | string | undefined;
      let field = "account";
      let msg = "An account with these details already exists.";
      
      const targetStr = Array.isArray(target) ? target.join(",") : String(target || "");
      if (targetStr.includes("username")) {
        field = "username";
        msg = "This username is already taken. Please choose another.";
      } else if (targetStr.includes("mobileNumber")) {
        field = "mobile";
        msg = "An account with this mobile number already exists. Please log in.";
      } else if (targetStr.includes("email")) {
        field = "email";
        msg = "This email is already registered. Please log in.";
      }

      return NextResponse.json(
        { success: false, error: msg, field },
        { status: 409 }
      );
    }
    console.error("Registration error:", error);
    return NextResponse.json({ success: false, error: "Internal server error" }, { status: 500 });
  }
}
