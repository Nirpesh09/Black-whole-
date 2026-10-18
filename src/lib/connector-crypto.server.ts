// Server-only: AES-256-GCM encryption for user connector API keys at rest.
// Keys are encrypted before being stored in user_connector_keys, so a database
// compromise does not expose plaintext API tokens.
//
// The encryption key is derived from CONNECTOR_ENCRYPTION_KEY (preferred) or
// falls back to SITE_GATE_SECRET / TURNSTILE_SECRET_KEY. If none are set, a
// dev-only key is used and a warning is logged — production MUST set one.

import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

const ENC_PREFIX = "enc:v1:";

function encryptionKey(): Buffer {
  const secret =
    process.env["CONNECTOR_ENCRYPTION_KEY"] ??
    process.env["SITE_GATE_SECRET"] ??
    process.env["TURNSTILE_SECRET_KEY"] ??
    "";
  if (!secret) {
    // Fail closed in production: never encrypt with a known dev key where real
    // user secrets are at stake. Dev environments may opt in explicitly.
    const isProd = process.env["NODE_ENV"] === "production";
    if (isProd) {
      throw new Error(
        "[connector-crypto] No encryption secret configured in production. Set CONNECTOR_ENCRYPTION_KEY.",
      );
    }
    console.warn(
      "[connector-crypto] No encryption secret configured — using insecure dev key. Set CONNECTOR_ENCRYPTION_KEY in production.",
    );
    return scryptSync("dev-only-insecure-connector-key", "blackwhole-salt", 32);
  }
  return scryptSync(secret, "blackwhole-connector-salt", 32);
}

/** Encrypt a plaintext API key. Returns "enc:v1:<base64>". */
export function encryptConnectorKey(plaintext: string): string {
  const key = encryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ENC_PREFIX + Buffer.concat([iv, tag, ciphertext]).toString("base64");
}

/**
 * Decrypt a stored connector key. Handles both encrypted ("enc:v1:…") and
 * legacy plaintext values (for keys saved before encryption was enabled).
 */
export function decryptConnectorKey(stored: string | null | undefined): string | null {
  if (!stored) return null;
  if (!stored.startsWith(ENC_PREFIX)) {
    // Legacy plaintext — return as-is (will be re-encrypted on next save)
    return stored;
  }
  try {
    const key = encryptionKey();
    const raw = Buffer.from(stored.slice(ENC_PREFIX.length), "base64");
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const ciphertext = raw.subarray(28);
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
