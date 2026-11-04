import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { env } from "../config/env.js";

export function newOpaqueToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function encryptSensitiveValue(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final(),
  ]);
  return [
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(".");
}

export function decryptSensitiveValue(value: string): string {
  const [ivText, tagText, ciphertextText] = value.split(".");
  if (!ivText || !tagText || !ciphertextText)
    throw new Error("Encrypted value is malformed.");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    encryptionKey(),
    Buffer.from(ivText, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(tagText, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextText, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

export function withDecryptedProfilePicture<
  T extends { profilePictureCiphertext: string | null },
>(profile: T) {
  const { profilePictureCiphertext, ...publicProfile } = profile;
  return {
    ...publicProfile,
    profilePicture: profilePictureCiphertext
      ? decryptSensitiveValue(profilePictureCiphertext)
      : null,
  };
}

function encryptionKey(): Buffer {
  const key = Buffer.from(env.PII_ENCRYPTION_KEY, "base64");
  if (key.length === 32) return key;
  if (env.NODE_ENV === "production") {
    throw new Error("PII_ENCRYPTION_KEY must be a base64-encoded 32-byte key.");
  }
  return createHash("sha256").update(env.PII_ENCRYPTION_KEY).digest();
}
