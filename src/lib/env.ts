import { z } from "zod";

const envSchema = z.object({
  // Node Environment
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  // App URL (Public)
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),

  // Database
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),

  // Authentication
  NEXTAUTH_URL: z.string().url().optional(),
  NEXTAUTH_SECRET: z.string().min(1, "NEXTAUTH_SECRET is required"),

  // Development OTP Mode (Only active when NODE_ENV !== "production")
  DEV_OTP_MODE: z.string().optional(),

  // MessageCentral VerifyNow (Required in production when not using DEV_OTP_MODE)
  MESSAGE_CENTRAL_AUTH_TOKEN: z.string().optional(),
  MESSAGE_CENTRAL_CUSTOMER_ID: z.string().optional(),

  // Legacy Twilio Verify variables (Optional/unused after MessageCentral migration)
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_VERIFY_SERVICE_SID: z.string().optional(),
  TWILIO_VERIFY_SIGNUP_SERVICE_SID: z.string().optional(),

  // Brevo Email API (Required in production for email OTP delivery)
  BREVO_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  if (process.env.SKIP_ENV_VALIDATION !== "true") {
    console.error("❌ Invalid environment variables:");
    parsed.error.issues.forEach((issue) => {
      console.error(`  - ${String(issue.path.join("."))}: ${issue.message}`);
    });
    throw new Error("Invalid environment variables");
  }
}

export const env = (parsed.success ? parsed.data : process.env) as z.infer<typeof envSchema>;

/**
 * Returns true ONLY when NODE_ENV !== "production" AND DEV_OTP_MODE === "true".
 * When NODE_ENV === "production", this function GUARANTEES returning false.
 */
export function isDevOtpMode(): boolean {
  return (
    process.env.NODE_ENV !== "production" &&
    process.env.DEV_OTP_MODE === "true"
  );
}
