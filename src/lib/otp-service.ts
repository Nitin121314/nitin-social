// src/lib/otp-service.ts
// Twilio Verify API v2 Service & Development OTP utilities
// Credentials are read server-side from environment variables.
// Never expose credentials to client-side code or logs.

import crypto from "crypto";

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
 * Normalizes a phone number to E.164 format (+91XXXXXXXXXX for Indian numbers).
 */
export function normalizeToE164(phone: string): string {
  const stripped = phone.replace(/[^\d+]/g, "");
  if (stripped.startsWith("+")) return stripped;
  if (stripped.startsWith("91") && stripped.length === 12) return "+" + stripped;
  if (stripped.length === 10) return "+91" + stripped;
  return "+" + stripped;
}

/**
 * Helper to obtain an authenticated Twilio client and Verify Service SID.
 */
function getTwilioVerifyConfig() {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const serviceSid = process.env.TWILIO_VERIFY_SERVICE_SID;

  if (!accountSid || !authToken || !serviceSid) {
    throw new Error(
      "Twilio Verify credentials are not configured. Please set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_VERIFY_SERVICE_SID in your .env file."
    );
  }

  return { accountSid, authToken, serviceSid };
}

/**
 * Sends a 4-digit SMS OTP using Twilio Verify API v2.
 * Twilio manages the code generation, delivery, and expiration.
 */
export async function sendTwilioVerification(to: string): Promise<void> {
  const { accountSid, authToken, serviceSid } = getTwilioVerifyConfig();

  const twilio = (await import("twilio")).default;
  const client = twilio(accountSid, authToken);

  await client.verify.v2
    .services(serviceSid)
    .verifications.create({
      to,
      channel: "sms",
    });
}

/**
 * Verifies a 4-digit code using Twilio Verify API v2.
 * Returns the verification status: "approved" when valid, or other status when invalid/expired.
 */
export async function checkTwilioVerification(
  to: string,
  code: string
): Promise<"approved" | "pending" | "canceled" | "failed"> {
  const { accountSid, authToken, serviceSid } = getTwilioVerifyConfig();

  const twilio = (await import("twilio")).default;
  const client = twilio(accountSid, authToken);

  const verificationCheck = await client.verify.v2
    .services(serviceSid)
    .verificationChecks.create({
      to,
      code,
    });

  return (verificationCheck.status as "approved" | "pending" | "canceled" | "failed") || "failed";
}

/**
 * Helper to obtain an authenticated Twilio client and dedicated Signup Verify Service SID.
 * Strictly requires TWILIO_VERIFY_SIGNUP_SERVICE_SID (no fallback to recovery service).
 */
function getTwilioSignupVerifyConfig() {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const serviceSid = process.env.TWILIO_VERIFY_SIGNUP_SERVICE_SID;

  if (!accountSid || !authToken || !serviceSid) {
    throw new Error(
      "Twilio Signup Verify credentials are not configured. Please set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_VERIFY_SIGNUP_SERVICE_SID in your .env file."
    );
  }

  return { accountSid, authToken, serviceSid };
}

/**
 * Sends a 6-digit SMS OTP for signup verification using dedicated Twilio Verify service.
 */
export async function sendTwilioSignupVerification(to: string): Promise<void> {
  const { accountSid, authToken, serviceSid } = getTwilioSignupVerifyConfig();

  const twilio = (await import("twilio")).default;
  const client = twilio(accountSid, authToken);

  await client.verify.v2
    .services(serviceSid)
    .verifications.create({
      to,
      channel: "sms",
    });
}

/**
 * Verifies a 6-digit signup OTP using dedicated Twilio Verify service.
 */
export async function checkTwilioSignupVerification(
  to: string,
  code: string
): Promise<"approved" | "pending" | "canceled" | "failed"> {
  const { accountSid, authToken, serviceSid } = getTwilioSignupVerifyConfig();

  const twilio = (await import("twilio")).default;
  const client = twilio(accountSid, authToken);

  const verificationCheck = await client.verify.v2
    .services(serviceSid)
    .verificationChecks.create({
      to,
      code,
    });

  return (verificationCheck.status as "approved" | "pending" | "canceled" | "failed") || "failed";
}

