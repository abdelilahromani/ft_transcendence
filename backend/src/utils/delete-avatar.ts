import path from "node:path";
import { unlink } from "node:fs/promises";

export async function deleteAvatar(avatarUrl: string): Promise<void> {
  const avatarDir = path.join(
    process.cwd(),
    "uploads",
    "avatars"
  );
  const prefix = "/uploads/avatars/";

  if (!avatarUrl.startsWith(prefix)) {
    throw new Error("Invalid avatar URL");
  }
  const filename = avatarUrl.slice(prefix.length);

  if (filename !== path.basename(filename)) {
    throw new Error("Invalid avatar filename");
  }
  const uuidFilePattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.webp$/;

  if (!uuidFilePattern.test(filename)) {
    throw new Error("Invalid avatar filename");
  }

  const filePath = path.join(avatarDir, filename);
  await unlink(filePath);
}