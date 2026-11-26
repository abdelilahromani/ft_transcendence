
import type { Request, Response, NextFunction } from "express";
import { prisma } from "../utils/prisma";
import {
  createApiKeyService,
  regenerateApiKeyService,
  revokeApiKeyService,
} from "../services/api-key.service";

export async function getApiKey(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = req.auth?.userId;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const key = await prisma.apiKey.findFirst({
      where: { userId },
      select: { id: true },
    });

    return res.json({ hasKey: !!key });
  } catch (error) {
    next(error);
  }
}

export async function createApiKey(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = req.auth?.userId;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const apiKey = await createApiKeyService(userId);

    return res.status(201).json({ apiKey });
  } catch (error) {
    next(error);
  }
}

export async function regenerateApiKey(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = req.auth?.userId;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const apiKey = await regenerateApiKeyService(userId);

    return res.json({ apiKey });
  } catch (error) {
    next(error);
  }
}

export async function revokeApiKey(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = req.auth?.userId;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    await revokeApiKeyService(userId);

    return res.status(204).send();
  } catch (error) {
    next(error);
  }
}
