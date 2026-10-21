// src/lib/email-service.ts
// Clean abstraction for transactional email sending (OTP verification)
// Designed to support pluggable providers (e.g. Resend, SendGrid, AWS SES, SMTP)

import { isDevOtpMode } from "./env";

export interface EmailProvider {
  name: string;
  sendVerificationOtp(to: string, otp: string): Promise<boolean>;
}

/**
 * Safe development provider:
 * Surfaces the OTP strictly in server logs for local development testing.
 * Only enabled when NODE_ENV !== "production" AND DEV_OTP_MODE === "true".
 */
export class DevEmailProvider implements EmailProvider {
  name = "dev-console";

  async sendVerificationOtp(to: string, otp: string): Promise<boolean> {
    if (!isDevOtpMode()) {
      throw new Error("DevEmailProvider cannot be used in production mode.");
    }
    console.log(`[DEV EMAIL OTP] Verification code for ${to}: ${otp}`);
    return true;
  }
}

/**
 * Production provider placeholder when no third-party email provider is yet configured.
 * Throws a clean, safe operational error advising configuration requirements.
 */
export class UnconfiguredEmailProvider implements EmailProvider {
  name = "unconfigured";

  async sendVerificationOtp(to: string): Promise<boolean> {
    console.warn(`[Email Service Warning] Attempted to send verification email to ${to}, but no production email provider is configured.`);
    throw new Error(
      "Email delivery service is currently not configured for production. Please configure an email service provider."
    );
  }
}

/**
 * Returns the active email provider based on environment configuration.
 */
export function getEmailProvider(): EmailProvider {
  if (isDevOtpMode()) {
    return new DevEmailProvider();
  }

  // Future pluggable providers can be checked here:
  // if (process.env.RESEND_API_KEY) return new ResendEmailProvider(process.env.RESEND_API_KEY);
  // if (process.env.SENDGRID_API_KEY) return new SendgridEmailProvider(process.env.SENDGRID_API_KEY);

  return new UnconfiguredEmailProvider();
}

/**
 * Sends a 6-digit email OTP using the active provider abstraction.
 */
export async function sendEmailVerificationOtp(to: string, otp: string): Promise<boolean> {
  const provider = getEmailProvider();
  return provider.sendVerificationOtp(to, otp);
}
