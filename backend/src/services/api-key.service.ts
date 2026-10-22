import crypto from "crypto";
import { prisma } from "../utils/prisma";

export function generateApiKey() {
  const rawKey = `tr_${crypto.randomBytes(32).toString("hex")}`;
  const keyHash = crypto.createHash("sha256").update(rawKey).digest("hex");

  return {
    rawKey,
    keyHash,
  };
}

export async function createApiKeyService(userId: string) {
  const { rawKey, keyHash } = generateApiKey();

  await prisma.apiKey.create({
    data: {
      userId,
      keyHash,
    },
  });

  return rawKey;
}

export async function regenerateApiKeyService(userId: string) {
  const { rawKey, keyHash } = generateApiKey();

  await prisma.apiKey.update({
    where: {
      userId,
    },
    data: {
      keyHash,
    },
  });

  return rawKey;
}

export async function revokeApiKeyService(userId: string) {
  await prisma.apiKey.delete({
    where: {
      userId,
    },
  });
}

export function hashApiKey(rawKey: string) {
  return crypto.createHash("sha256").update(rawKey).digest("hex");
}
