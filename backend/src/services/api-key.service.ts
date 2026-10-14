import crypto from "crypto";

export function generateApiKey() {
  const rawKey = `tr_${crypto.randomBytes(32).toString("hex")}`;
  const keyHash = crypto.createHash("sha256").update(rawKey).digest("hex");

  return {
    rawKey,
    keyHash,
  };
}
