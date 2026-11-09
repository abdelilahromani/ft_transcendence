import { z } from "zod";
import type {
  Request,
  Response,
  NextFunction 
} from "express";

import {
  updateProfileSchema
} from "../validators/user.validator";

import {
  UsernameAlreadyTakenError,
  UserNotFoundError,
  updateProfileService
} from "../services/user.service";

export async function updateProfile(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const result = updateProfileSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        message: "Invalid profile data",
        details: z.flattenError(result.error)
      });
    }
    const userId = req.auth?.userId;
    if (!userId) {
      return res.status(401).json({
        message: "Authentication required"
      });
    }
    const updatedUser = await updateProfileService(userId, result.data);
    return res.status(200).json(updatedUser);
  } catch (error) {
    if (error instanceof UsernameAlreadyTakenError) {
      return res.status(409).json({
        message: error.message
      })
    }
    if (error instanceof UserNotFoundError) {
      return res.status(404).json({
        message: error.message
      })
    }
    next(error);
  }
}