// src/lib/signup-service.ts
// Single authoritative service for activating verified signups into User + Profile records.
// Guarantees atomic creation, rollback safety, and strict verification enforcement.

import { db } from "@/server/db/prisma";
import { writeFile, mkdir } from "fs/promises";
import { join } from "path";
import { v4 as uuidv4 } from "uuid";
import { existsSync } from "fs";

export interface CompleteSignupResult {
  success: boolean;
  user?: {
    id: string;
    username: string | null;
    name: string | null;
    email: string | null;
    mobileNumber: string | null;
  };
  error?: string;
  field?: string;
  status: number;
  requiresMobileVerification?: boolean;
  requiresEmailVerification?: boolean;
}

/**
 * Safely processes and saves a base64 profile image if provided.
 */
export async function processProfileImage(imageDataUrl: string | null): Promise<string | null> {
  if (!imageDataUrl || typeof imageDataUrl !== "string") return null;

  // If already an uploaded URL or web link, return as-is
  if (imageDataUrl.startsWith("/uploads/") || imageDataUrl.startsWith("http://") || imageDataUrl.startsWith("https://")) {
    return imageDataUrl;
  }

  // Handle base64 data URLs
  if (imageDataUrl.startsWith("data:image/")) {
    try {
      const matches = imageDataUrl.match(/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/);
      if (matches && matches[2]) {
        const ext = matches[1] === "jpeg" ? "jpg" : matches[1];
        const buffer = Buffer.from(matches[2], "base64");
        // Enforce maximum 10 MB limit
        if (buffer.length <= 10 * 1024 * 1024) {
          const uploadsDir = join(process.cwd(), "public", "uploads");
          if (!existsSync(uploadsDir)) {
            await mkdir(uploadsDir, { recursive: true });
          }
          const filename = `${uuidv4()}.${ext}`;
          await writeFile(join(uploadsDir, filename), buffer);
          return `/uploads/${filename}`;
        }
      }
    } catch (err) {
      console.error("[Profile Image Save Error - Non-fatal]:", err);
    }
  }

  return null;
}

/**
 * Completes final account activation from a fully verified PendingSignup record.
 * Executes User creation, Profile creation, and PendingSignup deletion inside ONE atomic transaction.
 */
export async function completeSignup(
  pendingSignupId: string,
  imageDataUrl?: string | null
): Promise<CompleteSignupResult> {
  if (!pendingSignupId || typeof pendingSignupId !== "string") {
    return {
      success: false,
      error: "Missing or invalid pending registration session identifier.",
      status: 400,
    };
  }

  // 1. Load PendingSignup record
  const pending = await db.pendingSignup.findUnique({
    where: { id: pendingSignupId },
  });

  if (!pending) {
    return {
      success: false,
      error: "Registration session not found or already completed. Please log in or start over.",
      status: 404,
    };
  }

  // 2. Check overall session expiration
  if (new Date() > pending.expiresAt) {
    return {
      success: false,
      error: "Registration session has expired. Please register again.",
      status: 400,
    };
  }

  // 3. Confirm mandatory mobile verification has completed
  if (!pending.mobileVerified) {
    return {
      success: false,
      error: "Mobile number verification is required before your account can be activated.",
      status: 403,
      requiresMobileVerification: true,
    };
  }

  // 4. Confirm email verification if an email address was provided
  if (pending.email && !pending.emailVerified) {
    return {
      success: false,
      error: "Email verification is required before your account can be activated.",
      status: 403,
      requiresEmailVerification: true,
    };
  }

  // 4b. Verify required credentials and profile details exist
  if (!pending.hashedPassword || !pending.username || !pending.name) {
    return {
      success: false,
      error: "Registration details are incomplete. Please complete all steps.",
      status: 400,
    };
  }

  // 5. Pre-check uniqueness against User table
  const existingMobile = await db.user.findFirst({
    where: { mobileNumber: pending.mobileNumber },
    select: { id: true },
  });
  if (existingMobile) {
    return {
      success: false,
      error: "An account with this mobile number already exists. Please log in.",
      field: "mobile",
      status: 409,
    };
  }

  const existingUsername = await db.user.findUnique({
    where: { username: pending.username },
    select: { id: true },
  });
  if (existingUsername) {
    return {
      success: false,
      error: "This username is already taken. Please choose another.",
      field: "username",
      status: 409,
    };
  }

  if (pending.email) {
    const existingEmail = await db.user.findUnique({
      where: { email: pending.email },
      select: { id: true },
    });
    if (existingEmail) {
      return {
        success: false,
        error: "An account with this email already exists. Please log in.",
        field: "email",
        status: 409,
      };
    }
  }

  // 6. Process image if saved as data URL or passed in complete
  const finalImageUrl = await processProfileImage(imageDataUrl || pending.image);

  // 7. Atomic Transaction: Create User + Profile + Settings, Delete PendingSignup
  try {
    const now = new Date();

    const createdUser = await db.$transaction(async (tx) => {
      // 7a. Create User record with timestamps and already-hashed password
      const user = await tx.user.create({
        data: {
          name: pending.name,
          username: pending.username,
          mobileNumber: pending.mobileNumber,
          email: pending.email,
          password: pending.hashedPassword, // Preserved bcrypt hash (never double-hashed)
          dateOfBirth: pending.dateOfBirth,
          image: finalImageUrl,
          mobileVerified: now,
          emailVerified: pending.email && pending.emailVerified ? now : null,
          profile: {
            create: {
              isPrivate: false,
              isVerified: false,
            },
          },
          settings: {
            create: {
              theme: "system",
              language: "en",
            },
          },
        },
        select: {
          id: true,
          username: true,
          name: true,
          email: true,
          mobileNumber: true,
        },
      });

      // 7b. Delete the PendingSignup record ONLY after successful User creation
      await tx.pendingSignup.delete({
        where: { id: pending.id },
      });

      return user;
    });

    return {
      success: true,
      user: createdUser,
      status: 201,
    };
  } catch (error: any) {
    // 8. Critical Concurrency Protection: Handle P2002 Unique Constraint Race Conditions
    if (error?.code === "P2002") {
      const target = error.meta?.target;
      const targetStr = Array.isArray(target) ? target.join(",") : String(target || "");

      let field = "account";
      let msg = "An account with these details was just created. Please log in.";

      if (targetStr.includes("username")) {
        field = "username";
        msg = "This username was just registered by another user. Please choose another.";
      } else if (targetStr.includes("mobileNumber")) {
        field = "mobile";
        msg = "An account with this mobile number already exists. Please log in.";
      } else if (targetStr.includes("email")) {
        field = "email";
        msg = "An account with this email already exists. Please log in.";
      }

      return {
        success: false,
        error: msg,
        field,
        status: 409,
      };
    }

    console.error("[completeSignup Transaction Error]:", error);
    return {
      success: false,
      error: "An error occurred during account creation. Please try again.",
      status: 500,
    };
  }
}
