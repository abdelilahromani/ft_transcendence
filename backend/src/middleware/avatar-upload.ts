import multer from "multer";
import { fileTypeFromBuffer } from "file-type";

export class UnsupportedAvatarFormatError extends Error {
  constructor() {
    super("Unsupported image format");
    this.name = "UnsupportedAvatarFormatError";
  }
}

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 2 * 1024 * 1024
  },
  fileFilter: (_req, file, cb) => {
    if (
      file.mimetype === "image/jpeg" ||
      file.mimetype === "image/png"  ||
      file.mimetype === "image/webp"
    ) {
      cb(null, true);
    } else {
      cb(new UnsupportedAvatarFormatError());
    }
  }
});

export async function validateAvatar(buffer: Buffer) {
  const detectedType = await fileTypeFromBuffer(buffer);

  if (!detectedType) {
    return false;
  }

  if (
    detectedType.mime === "image/png" ||
    detectedType.mime === "image/jpeg" ||
    detectedType.mime === "image/webp"
  ) {
    return true;
  }
  return false;
}
