import crypto from "crypto";

export const BLUE_TICK_PRICE_PAISE = 29900; // ₹299.00
export const BLUE_TICK_CURRENCY = "INR";
export const VERIFICATION_DURATION_DAYS = 30;

interface CreateOrderParams {
  amountPaise?: number;
  receipt: string;
  notes?: Record<string, string>;
}

interface RazorpayOrderResponse {
  id: string;
  entity: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
}

/**
 * Creates a Razorpay Order via Razorpay REST API.
 * Uses test keys in TEST/SANDBOX mode.
 */
export async function createRazorpayOrder({
  amountPaise = BLUE_TICK_PRICE_PAISE,
  receipt,
  notes = {},
}: CreateOrderParams): Promise<{ success: boolean; order?: RazorpayOrderResponse; error?: string }> {
  const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    return {
      success: false,
      error: "Razorpay keys are not configured in the environment.",
    };
  }

  // Strict test-mode guard: Block any live merchant credentials
  if (keyId.startsWith("rzp_live_") || keySecret.startsWith("rzp_live_") || keySecret.startsWith("live_")) {
    throw new Error(
      "SECURITY VIOLATION: Razorpay LIVE credentials detected. Only TEST/SANDBOX mode keys (rzp_test_*) are permitted in this development stage."
    );
  }

  // Must be test key or placeholder
  const isAllowedTestKey = keyId.startsWith("rzp_test_") || keyId.includes("placeholder");
  if (!isAllowedTestKey) {
    return {
      success: false,
      error: "Invalid Razorpay Key configuration. Only Razorpay test keys (starting with 'rzp_test_') are allowed.",
    };
  }

  // If running with local development dummy placeholders, generate a safe mock order for test-drive
  if (keyId.includes("placeholder") || keySecret.includes("placeholder")) {
    const mockOrderId = `order_test_${crypto.randomBytes(8).toString("hex")}`;
    return {
      success: true,
      order: {
        id: mockOrderId,
        entity: "order",
        amount: amountPaise,
        currency: BLUE_TICK_CURRENCY,
        receipt,
        status: "created",
      },
    };
  }

  const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");

  try {
    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: BLUE_TICK_CURRENCY,
        receipt,
        notes,
      }),
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      console.error("[Razorpay createOrder Error]", errJson);
      return {
        success: false,
        error: errJson?.error?.description || `Razorpay order creation failed (HTTP ${res.status})`,
      };
    }

    const orderData = (await res.json()) as RazorpayOrderResponse;
    return { success: true, order: orderData };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Network error contacting Razorpay";
    console.error("[Razorpay API Exception]", err);
    return { success: false, error: message };
  }
}

/**
 * Validates Razorpay Payment Signature using HMAC-SHA256.
 * Formula: HMAC-SHA256(order_id + "|" + payment_id, secret) == signature
 */
export function verifyRazorpayPaymentSignature({
  orderId,
  paymentId,
  signature,
}: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keySecret) return false;

  // If mock test order in dev sandbox
  if (keySecret.includes("placeholder") && orderId.startsWith("order_test_")) {
    return signature === `sig_test_${orderId}_${paymentId}`;
  }

  try {
    const expectedSignature = crypto
      .createHmac("sha256", keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    const expectedBuf = Buffer.from(expectedSignature, "utf-8");
    const actualBuf = Buffer.from(signature, "utf-8");

    if (expectedBuf.length !== actualBuf.length) {
      return false;
    }

    return crypto.timingSafeEqual(expectedBuf, actualBuf);
  } catch (err) {
    console.error("[Razorpay Signature Verification Error]", err);
    return false;
  }
}

/**
 * Validates Razorpay Webhook Signature.
 */
export function verifyRazorpayWebhookSignature({
  rawBody,
  signature,
}: {
  rawBody: string;
  signature: string;
}): boolean {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookSecret) return false;

  try {
    const expectedSignature = crypto
      .createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest("hex");

    const expectedBuf = Buffer.from(expectedSignature, "utf-8");
    const actualBuf = Buffer.from(signature, "utf-8");

    if (expectedBuf.length !== actualBuf.length) {
      return false;
    }

    return crypto.timingSafeEqual(expectedBuf, actualBuf);
  } catch (err) {
    console.error("[Razorpay Webhook Verification Error]", err);
    return false;
  }
}
