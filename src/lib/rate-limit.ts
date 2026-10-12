import crypto from "crypto";

interface RateLimitInfo {
  count: number;
  resetAt: number;
}

const memoryStore = new Map<string, RateLimitInfo>();

// Cleanup expired entries periodically to prevent memory leaks (every 10 minutes)
if (typeof setInterval !== "undefined") {
  setInterval(() => {
    const now = Date.now();
    for (const [key, value] of memoryStore.entries()) {
      if (now > value.resetAt) {
        memoryStore.delete(key);
      }
    }
  }, 10 * 60 * 1000).unref?.();
}

/**
 * Creates a deterministic SHA-256 hash of the identifier to avoid storing PII in memory logs.
 */
export function hashIdentifier(identifier: string): string {
  return crypto.createHash("sha256").update(identifier).digest("hex");
}

/**
 * Safely extracts client IP.
 * WARNING: X-Forwarded-For can be easily spoofed by a raw client.
 * In production, this ONLY works securely if behind a trusted reverse proxy (Vercel, AWS ALB)
 * that overwrites the header.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getClientIp(req: Request | any): string {
  let ip = "127.0.0.1"; // Safe local fallback
  if (req?.headers) {
    if (typeof req.headers.get === "function") {
      ip = req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || ip;
    } else {
      ip = req.headers["x-forwarded-for"] || req.headers["x-real-ip"] || ip;
    }
  }
  return ip.split(",")[0].trim();
}

export async function clearRateLimit(namespace: string, rawKey: string): Promise<void> {
  const safeKey = `${namespace}:${rawKey}`;
  memoryStore.delete(safeKey);
}

export async function checkRateLimit(
  namespace: string,
  rawKey: string,
  maxAttempts: number,
  windowMs: number,
  recordAttempt: boolean = true
): Promise<{ success: boolean; resetTime?: number }> {
  const now = Date.now();
  // Namespace combined with sanitized/hashed key
  const safeKey = `${namespace}:${rawKey}`;

  const info = memoryStore.get(safeKey);

  if (!info || now > info.resetAt) {
    if (recordAttempt) {
      memoryStore.set(safeKey, { count: 1, resetAt: now + windowMs });
    }
    return { success: true };
  }

  if (info.count >= maxAttempts) {
    return { success: false, resetTime: info.resetAt };
  }

  if (recordAttempt) {
    info.count += 1;
    memoryStore.set(safeKey, info);
  }
  return { success: true };
}
