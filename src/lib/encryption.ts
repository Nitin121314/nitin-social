import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 16; // 128-bit IV for AES-GCM

/**
 * Retrieves and validates the 32-byte encryption key from the environment.
 * The key must be defined in DOCUMENT_ENCRYPTION_KEY as a 64-character hex string
 * or 32-byte raw string.
 */
function getEncryptionKey(): Buffer {
  const rawKey = process.env.DOCUMENT_ENCRYPTION_KEY;
  if (!rawKey) {
    throw new Error(
      "CRITICAL SECURITY CONFIGURATION ERROR: DOCUMENT_ENCRYPTION_KEY environment variable is not defined on the server."
    );
  }

  // If 64 hex characters (32 bytes)
  if (/^[0-9a-fA-F]{64}$/.test(rawKey)) {
    return Buffer.from(rawKey, "hex");
  }

  // If 32 UTF-8 bytes
  const buf = Buffer.from(rawKey, "utf-8");
  if (buf.length === 32) {
    return buf;
  }

  // Fallback to SHA-256 digest of key if length is not exactly 32 bytes
  return crypto.createHash("sha256").update(rawKey).digest();
}

export interface EncryptedPayload {
  encryptedData: Buffer;
  iv: string; // hex
  authTag: string; // hex
}

/**
 * Encrypts a private document buffer using AES-256-GCM.
 */
export function encryptDocumentBuffer(buffer: Buffer): EncryptedPayload {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    encryptedData: encrypted,
    iv: iv.toString("hex"),
    authTag: authTag.toString("hex"),
  };
}

/**
 * Decrypts an AES-256-GCM encrypted document buffer.
 */
export function decryptDocumentBuffer(
  encryptedData: Buffer,
  ivHex: string,
  authTagHex: string
): Buffer {
  const key = getEncryptionKey();
  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(authTagHex, "hex");

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(encryptedData),
    decipher.final(),
  ]);

  return decrypted;
}
