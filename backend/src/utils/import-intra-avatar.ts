import { validateAvatar } from "../middleware/avatar-upload";
import { processAvatar } from "./process-avatar";
import { saveAvatar } from "./save-avatar";

const MAX_AVATAR_SIZE = 2 * 1024 * 1024;

export async function importIntraAvatar(
  imageUrl: string,
  accessToken: string
): Promise<string | null> {
  try {
    const url = new URL(imageUrl);

    if (
      url.protocol !== "https:" ||
      url.hostname !== "cdn.intra.42.fr" ||
      url.port ||
      url.username ||
      url.password
    ) {
      return null;
    }

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok || !response.body) {
      await response.body?.cancel();
      return null;
    }

    const reader = response.body.getReader();
    const chunks: Buffer[] = [];
    let totalSize = 0;

    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      totalSize += value.byteLength;

      if (totalSize > MAX_AVATAR_SIZE) {
        await reader.cancel();
        return null;
      }

      chunks.push(Buffer.from(value));
    }

    const buffer = Buffer.concat(chunks);

    if (!(await validateAvatar(buffer))) {
      return null;
    }

    const processedAvatar = await processAvatar(buffer);

    return await saveAvatar(processedAvatar);
  } catch {
    console.error("Failed to import Intra avatar");
    return null;
  }
}