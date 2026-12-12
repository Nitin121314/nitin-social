import crypto from "crypto";

export const SETTINGS_EMAIL_OTP_TTL_MS = 5 * 60 * 1000;
export const SETTINGS_EMAIL_RESEND_COOLDOWN_SECONDS = 60;
export const SETTINGS_EMAIL_MAX_ATTEMPTS = 5;

export interface SettingsEmailChallenge {
  v: 1;
  email: string;
  otpHash: string;
  attempts: number;
  sentAt: number;
  nonce: string;
}

export function getSettingsEmailIdentifier(userId: string): string {
  return `settings_email_otp:${userId}`;
}

export function serializeSettingsEmailChallenge(challenge: SettingsEmailChallenge): string {
  return JSON.stringify(challenge);
}

export function parseSettingsEmailChallenge(rawToken: string): SettingsEmailChallenge | null {
  try {
    const parsed: unknown = JSON.parse(rawToken);
    if (!parsed || typeof parsed !== "object") {
      return null;
    }

    const candidate = parsed as Record<string, unknown>;
    if (
      candidate.v !== 1 ||
      typeof candidate.email !== "string" ||
      candidate.email.length === 0 ||
      typeof candidate.otpHash !== "string" ||
      candidate.otpHash.length === 0 ||
      typeof candidate.attempts !== "number" ||
      !Number.isInteger(candidate.attempts) ||
      candidate.attempts < 0 ||
      typeof candidate.sentAt !== "number" ||
      !Number.isFinite(candidate.sentAt) ||
      candidate.sentAt <= 0 ||
      typeof candidate.nonce !== "string" ||
      candidate.nonce.length === 0
    ) {
      return null;
    }

    return {
      v: 1,
      email: candidate.email,
      otpHash: candidate.otpHash,
      attempts: candidate.attempts,
      sentAt: candidate.sentAt,
      nonce: candidate.nonce,
    };
  } catch {
    return null;
  }
}

export function buildSettingsEmailChallengeToken(email: string, otpHash: string, sentAt: number): string {
  return serializeSettingsEmailChallenge({
    v: 1,
    email,
    otpHash,
    attempts: 0,
    sentAt,
    nonce: crypto.randomUUID(),
  });
}
