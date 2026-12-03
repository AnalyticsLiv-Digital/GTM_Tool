import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { getDb } from "@/lib/db";

/**
 * Per-user "bring your own key" settings. The Anthropic key is stored in MongoDB
 * encrypted with AES-256-GCM, with the user id as authenticated data, so a
 * ciphertext copied onto another user's record cannot be decrypted.
 */

type ClaudeSettingsDoc = {
  userId: string;
  encryptedKey: string;
  last4: string;
  model: string;
  updatedAt: Date;
};

export type ClaudeSettings = { apiKey: string | null; last4: string; model: string };

function encryptionKey(): Buffer {
  const secret = process.env.KEY_ENCRYPTION_SECRET || process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("Set KEY_ENCRYPTION_SECRET (or JWT_SECRET) to at least 32 characters.");
  }
  return createHash("sha256").update(`user-claude-key:${secret}`).digest();
}

function encrypt(plain: string, userId: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  cipher.setAAD(Buffer.from(userId, "utf8"));
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((part) => part.toString("base64url")).join(".");
}

function decrypt(value: string, userId: string): string | null {
  const key = encryptionKey();
  try {
    const [iv, tag, data] = value.split(".").map((part) => Buffer.from(part, "base64url"));
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(Buffer.from(userId, "utf8"));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    // Tampered, or the secret was rotated: the user has to enter the key again.
    return null;
  }
}

let indexReady: Promise<unknown> | null = null;

async function collection() {
  const col = (await getDb()).collection<ClaudeSettingsDoc>("claude_keys");
  indexReady ??= col.createIndex({ userId: 1 }, { unique: true }).catch((error) => {
    indexReady = null;
    throw error;
  });
  await indexReady;
  return col;
}

export async function getClaudeSettings(userId: string): Promise<ClaudeSettings | null> {
  const doc = await (await collection()).findOne({ userId });
  if (!doc) return null;
  return { apiKey: decrypt(doc.encryptedKey, userId), last4: doc.last4, model: doc.model };
}

export async function saveClaudeKey(userId: string, apiKey: string, model: string): Promise<void> {
  await (await collection()).updateOne(
    { userId },
    { $set: { encryptedKey: encrypt(apiKey, userId), last4: apiKey.slice(-4), model, updatedAt: new Date() } },
    { upsert: true }
  );
}

export async function saveClaudeModel(userId: string, model: string): Promise<void> {
  await (await collection()).updateOne({ userId }, { $set: { model, updatedAt: new Date() } });
}

export async function deleteClaudeSettings(userId: string): Promise<void> {
  await (await collection()).deleteOne({ userId });
}
