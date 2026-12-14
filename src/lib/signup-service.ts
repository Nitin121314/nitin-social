// src/lib/signup-service.ts
// Single authoritative service for activating verified signups into User + Profile records.
// Guarantees atomic creation, rollback safety, and strict verification enforcement.

import { db } from "@/server/db/prisma";
import { writeFile, mkdir } from "fs/promises";
import { join } from "path";
import { v4 as uuidv4 } from "uuid";
import { existsSync } from "fs";
import { put, del } from "@vercel/blob";

const MAX_SIGNUP_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB limit matching existing signup validation
const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|gif|avif)$/i;
const LOCAL_DEV_UPLOAD_REGEX =
  /^\/uploads\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.(jpe?g|png|webp|gif|avif)$/;

const ALLOWED_SIGNUP_IMAGE_TYPES: Record<string, { ext: string; contentType: string }> = {
  jpeg: { ext: "jpg", contentType: "image/jpeg" },
  jpg: { ext: "jpg", contentType: "image/jpeg" },
  png: { ext: "png", contentType: "image/png" },
  webp: { ext: "webp", contentType: "image/webp" },
  gif: { ext: "gif", contentType: "image/gif" },
  avif: { ext: "avif", contentType: "image/avif" },
};

function getBlobToken(): string | undefined {
  return process.env.NITIN_PUBLIC_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN;
}

function isTrustedBlobImageUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (!host.endsWith(".public.blob.vercel-storage.com")) return false;
    if (parsed.pathname.includes("..") || parsed.pathname.includes("\\")) return false;
    if (parsed.search || parsed.hash) return false;
    return IMAGE_EXT_REGEX.test(parsed.pathname);
  } catch {
    return false;
  }
}

function isAllowedExistingImageUrl(value: string): boolean {
  if (isTrustedBlobImageUrl(value)) return true;
  if (
    (!getBlobToken() || process.env.NODE_ENV !== "production") &&
    LOCAL_DEV_UPLOAD_REGEX.test(value)
  ) {
    return true;
  }
  return false;
}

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
 * Safely validates and persists a signup profile image to Vercel Blob (production)
 * or local public/uploads (local development fallback when no Blob token exists).
 * Returns the persisted URL along with any newly created Blob URL for orphan cleanup.
 */
async function processProfileImageWithTracking(
  imageDataUrl: string | null
): Promise<{ url: string | null; createdBlobUrl: string | null }> {
  if (!imageDataUrl || typeof imageDataUrl !== "string") {
    return { url: null, createdBlobUrl: null };
  }

  const trimmed = imageDataUrl.trim();
  if (!trimmed) {
    return { url: null, createdBlobUrl: null };
  }

  // Only allow already-trusted Blob URLs or local dev /uploads UUID paths (no arbitrary external URLs)
  if (trimmed.startsWith("/uploads/") || trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return {
      url: isAllowedExistingImageUrl(trimmed) ? trimmed : null,
      createdBlobUrl: null,
    };
  }

  // Handle base64 data URLs with strict MIME allowlist and size validation
  if (trimmed.startsWith("data:image/")) {
    try {
      const matches = trimmed.match(/^data:image\/([a-zA-Z0-9]+);base64,([A-Za-z0-9+/=]+)$/);
      if (!matches || !matches[1] || !matches[2]) {
        return { url: null, createdBlobUrl: null };
      }

      const imageSpec = ALLOWED_SIGNUP_IMAGE_TYPES[matches[1].toLowerCase()];
      if (!imageSpec) {
        return { url: null, createdBlobUrl: null };
      }

      const buffer = Buffer.from(matches[2], "base64");
      if (buffer.length === 0 || buffer.length > MAX_SIGNUP_IMAGE_BYTES) {
        return { url: null, createdBlobUrl: null };
      }

      const filename = `${uuidv4()}.${imageSpec.ext}`;
      const blobToken = getBlobToken();

      if (blobToken) {
        const blobPathname = `avatars/signup/${filename}`;
        const blob = await put(blobPathname, buffer, {
          access: "public",
          addRandomSuffix: false,
          contentType: imageSpec.contentType,
          token: blobToken,
        });
        return { url: blob.url, createdBlobUrl: blob.url };
      }

      // Local development fallback ONLY when Blob storage is not configured
      if (process.env.NODE_ENV !== "production") {
        const uploadsDir = join(process.cwd(), "public", "uploads");
        if (!existsSync(uploadsDir)) {
          await mkdir(uploadsDir, { recursive: true });
        }
        await writeFile(join(uploadsDir, filename), buffer);
        return { url: `/uploads/${filename}`, createdBlobUrl: null };
      }

      console.error("[Profile Image Save Error - Non-fatal] Vercel Blob token is not configured in production.");
    } catch {
      console.error("[Profile Image Save Error - Non-fatal] Failed to persist signup avatar.");
    }
  }

  return { url: null, createdBlobUrl: null };
}

/**
 * Safely processes and saves a base64 profile image if provided.
 */
export async function processProfileImage(imageDataUrl: string | null): Promise<string | null> {
  const { url } = await processProfileImageWithTracking(imageDataUrl);
  return url;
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
  const { url: finalImageUrl, createdBlobUrl } = await processProfileImageWithTracking(
    imageDataUrl || pending.image
  );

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
  } catch (error: unknown) {
    // Best-effort cleanup ONLY of the exact Blob uploaded during this failed signup attempt
    const blobToken = getBlobToken();
    if (createdBlobUrl && blobToken) {
      await del(createdBlobUrl, { token: blobToken }).catch(() => {
        console.error("[Signup Avatar Cleanup Error] Failed to delete orphaned signup Blob.");
      });
    }

    // 8. Critical Concurrency Protection: Handle P2002 Unique Constraint Race Conditions
    const prismaError =
      error && typeof error === "object"
        ? (error as { code?: unknown; meta?: { target?: unknown } })
        : null;

    if (prismaError?.code === "P2002") {
      const target = prismaError.meta?.target;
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
