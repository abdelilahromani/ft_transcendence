import type { Request, Response, NextFunction } from "express";
import {
  createApiKeyService,
  regenerateApiKeyService,
  revokeApiKeyService,
} from "../services/api-key.service";

export async function createApiKey(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = "user123";
    const rawKey = await createApiKeyService(userId);

    return res.status(201).json({
      apiKey: rawKey,
    });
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
    const userId = "user123";
    const rawKey = await regenerateApiKeyService(userId);

    return res.status(200).json({
      apiKey: rawKey,
    });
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
    const userId = "user123";
    await revokeApiKeyService(userId);

    return res.status(204).send();
  } catch (error) {
    next(error);
  }
}
