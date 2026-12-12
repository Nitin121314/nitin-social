// src/lib/email-service.ts
// Clean abstraction for transactional email sending (OTP verification)
// Designed to support pluggable providers (e.g. Brevo HTTP API)

import { isDevOtpMode } from "./env";

export interface EmailProvider {
  name: string;
  sendVerificationOtp(to: string, otp: string): Promise<boolean>;
  sendPasswordResetOtp(to: string, otp: string): Promise<boolean>;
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

  async sendPasswordResetOtp(to: string, otp: string): Promise<boolean> {
    if (!isDevOtpMode()) {
      throw new Error("DevEmailProvider cannot be used in production mode.");
    }
    console.log(`[DEV EMAIL OTP] Password reset code for ${to}: ${otp}`);
    return true;
  }
}

export interface EmailSender {
  email: string;
  name: string;
}

/**
 * Parses EMAIL_FROM supporting either "user@example.com" or "Display Name <user@example.com>".
 * Returns null if missing or malformed so boot never throws and invalid configs stay disabled.
 */
export function parseEmailFrom(rawFrom: string | undefined): EmailSender | null {
  const trimmed = rawFrom?.trim();
  if (!trimmed) {
    return null;
  }

  const emailRegex = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
  let name = "Nitin Social";
  let email = trimmed;

  const openIdx = trimmed.lastIndexOf("<");
  const closeIdx = trimmed.lastIndexOf(">");
  if (openIdx !== -1 || closeIdx !== -1) {
    if (openIdx === -1 || closeIdx !== trimmed.length - 1 || closeIdx <= openIdx + 1) {
      return null;
    }

    const rawName = trimmed
      .slice(0, openIdx)
      .trim()
      .replace(/^["']|["']$/g, "")
      .trim();
    email = trimmed.slice(openIdx + 1, closeIdx).trim();
    if (rawName) {
      name = rawName;
    }
  }

  if (!emailRegex.test(email)) {
    return null;
  }

  return { email, name };
}

/**
 * Production email provider backed by the Brevo Transactional HTTP API via native fetch.
 */
export class BrevoEmailProvider implements EmailProvider {
  name = "brevo";

  constructor(
    private readonly apiKey: string,
    private readonly sender: EmailSender
  ) {}

  async sendVerificationOtp(to: string, otp: string): Promise<boolean> {
    const subject = "Your Nitin Social verification code";
    const text = [
      "Nitin Social Email Verification",
      "",
      `Your verification code is: ${otp}`,
      "",
      "This verification code expires in 5 minutes.",
      "If you did not request to sign up for Nitin Social, you can safely ignore this email.",
    ].join("\n");

    const html = this.buildOtpHtml({
      heading: "Nitin Social",
      intro: "Use the verification code below to verify your email address:",
      otp,
      ignoreNotice: "If you did not request to sign up for Nitin Social, you can safely ignore this email.",
    });

    return this.sendEmail({ to, subject, html, text });
  }

  async sendPasswordResetOtp(to: string, otp: string): Promise<boolean> {
    const subject = "Reset your Nitin Social password";
    const text = [
      "Nitin Social Password Reset",
      "",
      `Your password reset code is: ${otp}`,
      "",
      "Use this verification code to reset your Nitin Social password. This code expires in 5 minutes.",
      "If you did not request a password reset for Nitin Social, you can safely ignore this email.",
    ].join("\n");

    const html = this.buildOtpHtml({
      heading: "Nitin Social Password Reset",
      intro: "Use the verification code below to reset your Nitin Social password:",
      otp,
      ignoreNotice: "If you did not request a password reset for Nitin Social, you can safely ignore this email.",
    });

    return this.sendEmail({ to, subject, html, text });
  }

  private buildOtpHtml(params: {
    heading: string;
    intro: string;
    otp: string;
    ignoreNotice: string;
  }): string {
    return `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #111827;">
        <h2 style="margin: 0 0 12px; font-size: 20px; font-weight: 600;">${params.heading}</h2>
        <p style="margin: 0 0 16px; font-size: 15px; line-height: 1.5; color: #374151;">
          ${params.intro}
        </p>
        <div style="margin: 20px 0; padding: 16px; background-color: #f3f4f6; border-radius: 8px; text-align: center; font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #111827;">
          ${params.otp}
        </div>
        <p style="margin: 0 0 12px; font-size: 14px; line-height: 1.5; color: #4b5563;">
          This verification code expires in 5 minutes.
        </p>
        <p style="margin: 0; font-size: 13px; line-height: 1.5; color: #6b7280;">
          ${params.ignoreNotice}
        </p>
      </div>
    `.trim();
  }

  private async sendEmail(params: {
    to: string;
    subject: string;
    html: string;
    text: string;
  }): Promise<boolean> {
    const controller = new AbortController();
    const timeoutMs = 10_000;
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": this.apiKey,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          sender: {
            email: this.sender.email,
            name: this.sender.name,
          },
          to: [{ email: params.to }],
          subject: params.subject,
          htmlContent: params.html,
          textContent: params.text,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        console.error(`[Brevo Email Error] Request failed with HTTP status ${response.status}.`);
        throw new Error("Email delivery failed.");
      }

      return true;
    } catch (error: unknown) {
      if (error instanceof Error && error.name === "AbortError") {
        console.error(`[Brevo Email Error] Request timed out after ${timeoutMs}ms.`);
      } else if (!(error instanceof Error && error.message === "Email delivery failed.")) {
        console.error("[Brevo Email Error] Failed to reach email delivery service.");
      }
      throw new Error("Failed to send verification email. Please try again.");
    } finally {
      clearTimeout(timeoutId);
    }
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

  async sendPasswordResetOtp(to: string): Promise<boolean> {
    console.warn(`[Email Service Warning] Attempted to send password reset email to ${to}, but no production email provider is configured.`);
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

  const apiKey = process.env.BREVO_API_KEY?.trim();
  const sender = parseEmailFrom(process.env.EMAIL_FROM);
  if (apiKey && sender) {
    return new BrevoEmailProvider(apiKey, sender);
  }

  return new UnconfiguredEmailProvider();
}

/**
 * Sends a 6-digit email OTP using the active provider abstraction.
 */
export async function sendEmailVerificationOtp(to: string, otp: string): Promise<boolean> {
  const provider = getEmailProvider();
  return provider.sendVerificationOtp(to, otp);
}

/**
 * Sends a password-reset OTP email using the active provider abstraction.
 */
export async function sendPasswordResetOtpEmail(to: string, otp: string): Promise<boolean> {
  const provider = getEmailProvider();
  return provider.sendPasswordResetOtp(to, otp);
}
