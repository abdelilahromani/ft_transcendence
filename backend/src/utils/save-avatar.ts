import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";


export async function saveAvatar(buffer: Buffer): Promise<string> {
  const avatarDir = path.join(process.cwd(), "uploads", "avatars");
  await mkdir(avatarDir, { recursive: true });

  const filename = `${randomUUID()    }.webp`;
  const filePath = path.join(avatarDir, filename);

  await writeFile(filePath, buffer);
  return `/uploads/avatars/${filename}`;;
}
