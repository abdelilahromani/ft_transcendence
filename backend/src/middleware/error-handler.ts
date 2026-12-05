import { UnsupportedAvatarFormatError } from "../middleware/avatar-upload"
import multer from "multer";
import type { NextFunction, Request, Response } from "express";

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (
    error instanceof SyntaxError &&
    "type" in error &&
    error.type === "entity.parse.failed"
  ) {
    return res.status(400).json({ message: "Invalid JSON body" });
  }

  console.error(error);
  if (error instanceof UnsupportedAvatarFormatError) {
  return res.status(415).json({
      message: "Unsupported image format"
    });
  }

  if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({
      message: "Image is too large"
    });
  }

  return res.status(500).json({
    message: "Internal server error"
  });
}
