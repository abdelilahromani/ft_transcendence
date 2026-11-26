import { z } from "zod";
import type {
  Request,
  Response,
  NextFunction
} from "express";

import {
  platformUsersQueryValidator,
  updateProfileSchema
} from "../validators/user.validator";

import {
  UsernameAlreadyTakenError,
  UserNotFoundError,
  updateProfileService,
  updateAvatarService,
  getUserProfileService,
  getPlatformUsersService,
} from "../services/user.service";
import { validateAvatar } from "../middleware/avatar-upload";
import { processAvatar } from "../utils/process-avatar";
import { saveAvatar } from "../utils/save-avatar";
import { deleteAvatar } from "../utils/delete-avatar";
import { getCurrentUserService } from "../services/auth.service";

export async function getPlatformUsers(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const currentUserId = req.auth?.userId;

  if (!currentUserId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const result = platformUsersQueryValidator.safeParse(req.query);

  if (!result.success) {
    res.status(400).json({
      message: "Invalid user search",
      errors: z.flattenError(result.error),
    });
    return;
  }

  try {
    const users = await getPlatformUsersService(
      currentUserId,
      result.data,
    );
    res.status(200).json({ users });
  } catch (error) {
    next(error);
  }
}

export async function updateProfile(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.auth?.userId;
    if (!userId) {
      return res.status(401).json({
        message: "Authentication required"
      });
    }
    const result = updateProfileSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        message: "Invalid profile data",
        details: z.flattenError(result.error)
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

export async function uploadAvatar(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.auth?.userId;
    if (!userId) {
      return res.status(401).json({
        message: "Authentication required"
      });
    }
    if (!req.file) {
      return res.status(400).json({
        message: "Avatar file required"
      })
    }
    const validAvatar = await validateAvatar(req.file.buffer);
    if (!validAvatar) {
      return res.status(415).json({
        message: "Unsupported image format"
      })
    }
    let processedAvatar: Buffer;
    try {
      processedAvatar = await processAvatar(req.file.buffer);
    } catch {
      return res.status(422).json({
        message: "Invalid or corrupted image"
      });
    }
    const currentUser = await getCurrentUserService(userId);
    if (!currentUser) {
      return res.status(404).json({
        message: "User not found"
      });
    }
    const oldAvatarUrl = currentUser.avatarUrl;
    const avatarUrl = await saveAvatar(processedAvatar);
    try {
      const updatedUser = await updateAvatarService(userId, avatarUrl);
      if (oldAvatarUrl && oldAvatarUrl.startsWith("/uploads/avatars/")) {
        try {
          await deleteAvatar(oldAvatarUrl);
        } catch (cleanupError) {
          console.error("Failed to clean up avatar:", cleanupError);
        }
      }
      return res.status(200).json(updatedUser)
    } catch (error) {
      try {
        await deleteAvatar(avatarUrl);
      } catch (cleanupError) {
        console.error("Failed to clean up avatar:", cleanupError);
      }
      throw error;
    }

  } catch (error) {
    if (error instanceof UserNotFoundError) {
      return res.status(404).json({
        message: error.message
      })
    }
    next(error);
  }
}

export async function getUserProfile(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.params.userId;

    const result = z.uuid().safeParse(userId);

    if (!result.success) {
      return res.status(400).json({
        message: "Invalid user ID"
      });
    }

    const user = await getUserProfileService(result.data);

    return res.status(200).json(user);

  } catch (error) {
    if (error instanceof UserNotFoundError) {
      return res.status(404).json({
        message: error.message
      });
    }

    next(error);
  }
}
