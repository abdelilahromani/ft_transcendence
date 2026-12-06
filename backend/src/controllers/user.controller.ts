import { z } from "zod";
import type {
  Request,
  Response,
  NextFunction
} from "express";
import type { Server } from "socket.io";
import { userRoom } from "../sockets/presence.socket";
import { emitNotificationCreated } from "../sockets/notification.socket";

import {
  platformUsersQueryValidator,
  updateProfileSchema,
  deleteAccountSchema
} from "../validators/user.validator";

import {
  AdminUserNotFoundError,
  LastAdminDeleteError,
  TeamAdminDeleteError,
} from "../services/account-deletion.service";

import {
  UsernameAlreadyTakenError,
  UserNotFoundError,
  updateProfileService,
  updateAvatarService,
  getUserProfileService,
  getPlatformUsersService,
  deleteOwnAccountService,
} from "../services/user.service";
import { validateAvatar } from "../middleware/avatar-upload";
import { processAvatar } from "../utils/process-avatar";
import { saveAvatar } from "../utils/save-avatar";
import { deleteAvatar } from "../utils/delete-avatar";
import { getCurrentUserService } from "../services/auth.service";
import { emitAccountDeleted } from "../sockets/account.socket";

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

export async function deleteOwnAccount(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = req.auth?.userId;

    if (!userId) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    const result = deleteAccountSchema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        message: "Invalid deletion confirmation",
        details: z.flattenError(result.error),
      });
    }

    const deletion = await deleteOwnAccountService(userId);
    res.clearCookie("token", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });

    const io = req.app.get("io") as Server | undefined;

    try {
      io?.in(userRoom(userId)).disconnectSockets(true);

      if (io) {
        emitAccountDeleted(io, deletion.refreshUserIds);
        for (const notification of deletion.notifications) {
          emitNotificationCreated(io, notification);
        }
      }
    } catch (socketError) {
      console.error(
        "Failed to notify sockets after account deletion",
        socketError,
      );
    }

    const refreshPresenceSnapshots = req.app.get(
      "refreshPresenceSnapshots"
    ) as
      | ((userIds: string[]) => Promise<void>)
      | undefined;

    if (
      refreshPresenceSnapshots &&
      deletion.affectedFriendIds.length > 0
    ) {
      try {
        await refreshPresenceSnapshots(
          deletion.affectedFriendIds
        );
      } catch (refreshError) {
        console.error(
          "Failed to refresh presence after account deletion",
          refreshError,
        );
      }
    }

    if (deletion.avatarUrl?.startsWith("/uploads/avatars/")) {
      try {
        await deleteAvatar(deletion.avatarUrl);
      } catch (cleanupError) {
        console.error(
          "Failed to clean up deleted user's avatar",
          cleanupError,
        );
      }
    }

    return res.status(204).send();

  } catch (error) {
    if (error instanceof AdminUserNotFoundError) {
      return res.status(404).json({
        message: error.message,
      });
    }

    if (error instanceof LastAdminDeleteError) {
      return res.status(409).json({
        message: error.message,
      });
    }

    if (error instanceof TeamAdminDeleteError) {
      return res.status(409).json({
        message:
          "You must delete your administered teams before deleting your account",
      });
    }

    next(error);
  }
}