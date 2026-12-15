// src/lib/otp-service.ts
// MessageCentral VerifyNow v3 Service & Development OTP utilities
// Credentials are read server-side from environment variables.
// Never expose credentials, tokens, verification IDs, or OTP codes to client-side code or logs.

import crypto from "crypto";
import { COUNTRIES } from "./countries";

const MESSAGE_CENTRAL_BASE_URL = "https://cpaas.messagecentral.com";
const MESSAGE_CENTRAL_TIMEOUT_MS = 10_000;
const MC_VERIFY_PREFIX = "MC_VERIFY:";

const DIAL_CODES_DESC: string[] = Array.from(
  new Set(COUNTRIES.map((country) => country.dialCode.replace(/\D/g, "")).filter(Boolean))
).sort((a, b) => b.length - a.length);

/**
 * Generates a random EXACTLY 4-digit OTP between 1000 and 9999.
 * Never uses fixed numbers like 1234.
 */
export function generateRandom4DigitOtp(): string {
  return crypto.randomInt(1000, 10000).toString();
}

/**
 * Generates a random cryptographically secure EXACTLY 6-digit OTP between 100000 and 999999.
 * Used for signup verification flows.
 */
export function generateRandom6DigitOtp(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

/**
 * Normalizes a phone number to E.164 format (+91XXXXXXXXXX for Indian 10-digit numbers).
 */
export function normalizeToE164(phone: string): string {
  const stripped = phone.replace(/[^\d+]/g, "");
  if (stripped.startsWith("+")) return stripped;
  if (stripped.startsWith("00") && stripped.length > 2) return "+" + stripped.slice(2);
  if (stripped.startsWith("91") && stripped.length === 12) return "+" + stripped;
  if (stripped.length === 10) return "+91" + stripped;
  return "+" + stripped;
}

/**
 * Splits an E.164 phone number into MessageCentral's separate `countryCode` (without +)
 * and national `mobileNumber` by matching the longest country dial code first.
 */
export function splitE164PhoneNumber(phone: string): {
  countryCode: string;
  mobileNumber: string;
} {
  const e164 = normalizeToE164(phone);
  if (!/^\+[1-9]\d{6,14}$/.test(e164)) {
    throw new Error("Invalid mobile number format.");
  }

  const allDigits = e164.slice(1);
  for (const dialDigits of DIAL_CODES_DESC) {
    if (allDigits.startsWith(dialDigits) && allDigits.length > dialDigits.length) {
      const mobileNumber = allDigits.slice(dialDigits.length);
      if (mobileNumber.length >= 4 && !/^0+$/.test(mobileNumber)) {
        return { countryCode: dialDigits, mobileNumber };
      }
    }
  }

  throw new Error("Unsupported country code for SMS verification.");
}

/**
 * Formats a MessageCentral verificationId for persistence in existing OTP hash columns.
 */
export function formatMessageCentralVerificationHash(verificationId: string): string {
  return `${MC_VERIFY_PREFIX}${verificationId}`;
}

/**
 * Extracts a MessageCentral verificationId from a stored OTP hash string if present.
 */
export function extractMessageCentralVerificationId(storedValue: string | null | undefined): string | null {
  if (!storedValue || !storedValue.startsWith(MC_VERIFY_PREFIX)) {
    return null;
  }
  const verificationId = storedValue.slice(MC_VERIFY_PREFIX.length).trim();
  return verificationId.length > 0 ? verificationId : null;
}

/**
 * Returns true if the stored hash is an external provider sentinel rather than a bcrypt hash.
 */
export function isExternalOtpHash(storedValue: string | null | undefined): boolean {
  return Boolean(
    storedValue &&
      (storedValue === "TWILIO_VERIFY" || storedValue.startsWith(MC_VERIFY_PREFIX))
  );
}

function getMessageCentralAuthToken(): string {
  const authToken = process.env.MESSAGE_CENTRAL_AUTH_TOKEN?.trim();
  if (!authToken) {
    throw new Error("SMS verification service is not configured.");
  }
  return authToken;
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), MESSAGE_CENTRAL_TIMEOUT_MS);

  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

async function requestMessageCentralWithAuth(
  url: string,
  method: "GET" | "POST",
  operationLabel: string
): Promise<{ ok: boolean; status: number; payload: Record<string, unknown> | null }> {
  const authToken = getMessageCentralAuthToken();

  try {
    const response = await fetchWithTimeout(url, {
      method,
      headers: {
        authToken,
        accept: "application/json",
      },
    });

    const payload = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    return { ok: response.ok, status: response.status, payload };
  } catch (error: unknown) {
    if (error instanceof Error && error.name === "AbortError") {
      console.error(
        `[MessageCentral ${operationLabel} Error] Request timed out after ${MESSAGE_CENTRAL_TIMEOUT_MS}ms.`
      );
    } else {
      console.error(`[MessageCentral ${operationLabel} Error] Network request failed.`);
    }
    throw new Error(`SMS ${operationLabel.toLowerCase()} request failed.`);
  }
}

function isMessageCentralSuccessCode(value: unknown): boolean {
  return value === 200 || value === "200";
}

/**
 * Sends a 4-digit or 6-digit SMS OTP via MessageCentral VerifyNow.
 * Returns only the MessageCentral `verificationId` for server-side persistence.
 */
export async function sendMessageCentralVerification(
  to: string,
  otpLength: 4 | 6
): Promise<string> {
  const { countryCode, mobileNumber } = splitE164PhoneNumber(to);
  const params = new URLSearchParams({
    flowType: "SMS",
    countryCode,
    mobileNumber,
    otpLength: String(otpLength),
  });

  const endpoint = `${MESSAGE_CENTRAL_BASE_URL}/verification/v3/send?${params.toString()}`;
  const { ok, status, payload } = await requestMessageCentralWithAuth(endpoint, "POST", "Send");

  const data = (payload?.data ?? null) as Record<string, unknown> | null;
  const rawVerificationId = data?.verificationId;
  const verificationId =
    typeof rawVerificationId === "string"
      ? rawVerificationId.trim()
      : typeof rawVerificationId === "number" && Number.isFinite(rawVerificationId)
        ? String(rawVerificationId)
        : "";

  if (!ok || !isMessageCentralSuccessCode(payload?.responseCode) || !verificationId) {
    const providerCode =
      typeof payload?.responseCode === "number" || typeof payload?.responseCode === "string"
        ? String(payload.responseCode)
        : "unknown";
    console.error(
      `[MessageCentral Send Error] Delivery failed (HTTP ${status}, responseCode=${providerCode}).`
    );
    throw new Error("Failed to send verification SMS.");
  }

  return verificationId;
}

/**
 * Verifies an OTP code with MessageCentral VerifyNow using the stored `verificationId`.
 * Returns true ONLY when responseCode === 200 and data.verificationStatus === "VERIFICATION_COMPLETED".
 */
export async function checkMessageCentralVerification(
  verificationId: string,
  code: string
): Promise<boolean> {
  const cleanVerificationId = verificationId.trim();
  const cleanCode = code.trim();
  if (!cleanVerificationId || !cleanCode) {
    return false;
  }

  const params = new URLSearchParams({
    verificationId: cleanVerificationId,
    code: cleanCode,
  });

  const endpoint = `${MESSAGE_CENTRAL_BASE_URL}/verification/v3/validateOtp?${params.toString()}`;
  const { ok, status, payload } = await requestMessageCentralWithAuth(
    endpoint,
    "GET",
    "Validate"
  );

  if (!ok) {
    console.error(`[MessageCentral Validate Error] Validation request returned HTTP ${status}.`);
    return false;
  }

  const data = (payload?.data ?? null) as Record<string, unknown> | null;
  return (
    isMessageCentralSuccessCode(payload?.responseCode) &&
    data?.verificationStatus === "VERIFICATION_COMPLETED"
  );
}
