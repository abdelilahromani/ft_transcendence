import type { Request, Response, NextFunction } from "express";
import { hashApiKey } from "../services/api-key.service";
import { prisma } from "../utils/prisma";

export async function apiKeyAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      return res.status(401).json({
        error: "API key required",
      });
    }

    const [scheme, rawKey] = authHeader.split(" ");

    if (scheme !== "Bearer" || !rawKey) {
      return res.status(401).json({
        error: "Invalid authorization header",
      });
    }

    const keyHash = hashApiKey(rawKey);

    const apiKey = await prisma.apiKey.findUnique({
      where: {
        keyHash,
      },
    });

    if (!apiKey) {
      return res.status(401).json({
        error: "Invalid API key",
      });
    }

    req.auth = { ...req.auth, userId: apiKey.userId, authType: "apiKey" };

    next();
  } catch (error) {
    next(error);
  }
}
