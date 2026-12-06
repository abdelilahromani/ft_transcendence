import type { NextFunction, Request, Response } from "express";
import type { Server } from "socket.io";
import { z } from "zod";
import {
  getCurrentUserService as getUserByIdService,
  UserAlreadyExistsError,
} from "../services/auth.service";
import {
  AdminSelfDeleteError,
  AdminSelfRoleChangeError,
  AdminPromotionRequiresRequestError,
  AdminRoleChangeConflictError,
  AdminRoleManagementDeniedError,
  AdminRoleUnchangedError,
  AdminUserNotFoundError,
  deleteAdminUserService,
  getAdminUsersService,
  LastAdminDeleteError,
  LastAdminRequiredError,
  TeamAdminDeleteError,
  TeamAdminRoleChangeError,
  updateAdminUserService,
  updateAdminUserRoleService,
} from "../services/admin.service";
import {
  adminUsersQueryValidator,
  adminUserIdValidator,
  updateAdminUserValidator,
  updateAdminUserRoleValidator,
} from "../validators/admin.validator";
import { userRoom } from "../sockets/presence.socket";
import { deleteAvatar } from "../utils/delete-avatar";
import { emitNotificationCreated } from "../sockets/notification.socket";
import { emitAccountDeleted } from "../sockets/account.socket";

export async function deleteAdminUser(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const currentUserId = req.auth?.userId;

  if (!currentUserId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const result = adminUserIdValidator.safeParse(req.params.userId);

  if (!result.success) {
    res.status(400).json({ message: "Invalid user ID" });
    return;
  }

  try {
    const deletion = await deleteAdminUserService(result.data, currentUserId);
    const io = req.app.get("io") as Server | undefined;
    io?.in(userRoom(result.data)).disconnectSockets(true);
    if (io) {
      emitAccountDeleted(io, deletion.refreshUserIds);
      for (const notification of deletion.notifications) {
        emitNotificationCreated(io, notification);
      }
    }

    const refreshPresenceSnapshots = req.app.get("refreshPresenceSnapshots") as
      | ((userIds: string[]) => Promise<void>)
      | undefined;

    if (refreshPresenceSnapshots && deletion.affectedFriendIds.length > 0) {
      try {
        await refreshPresenceSnapshots(deletion.affectedFriendIds);
      } catch (refreshError) {
        console.error(
          "Failed to refresh presence after deleting a user",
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

    res.status(204).send();
  } catch (error) {
    if (error instanceof AdminUserNotFoundError) {
      res.status(404).json({ message: error.message });
      return;
    }

    if (error instanceof AdminRoleManagementDeniedError) {
      res.status(403).json({ message: error.message });
      return;
    }

    if (
      error instanceof AdminSelfDeleteError ||
      error instanceof LastAdminDeleteError ||
      error instanceof TeamAdminDeleteError
    ) {
      res.status(409).json({ message: error.message });
      return;
    }

    next(error);
  }
}

export async function updateAdminUser(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const currentUserId = req.auth?.userId;
  if (!currentUserId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const userIdResult = adminUserIdValidator.safeParse(req.params.userId);

  if (!userIdResult.success) {
    res.status(400).json({ message: "Invalid user ID" });
    return;
  }

  const dataResult = updateAdminUserValidator.safeParse(req.body);

  if (!dataResult.success) {
    res.status(400).json({
      message: "Invalid user data",
      errors: z.flattenError(dataResult.error),
    });
    return;
  }

  try {
    const { user, notification } = await updateAdminUserService(
      userIdResult.data,
      currentUserId,
      dataResult.data,
    );
    const io = req.app.get("io") as Server | undefined;
    if (io && notification) emitNotificationCreated(io, notification);
    res.status(200).json(user);
  } catch (error) {
    if (error instanceof AdminUserNotFoundError) {
      res.status(404).json({ message: error.message });
      return;
    }

    if (
      error instanceof UserAlreadyExistsError ||
      error instanceof LastAdminRequiredError ||
      error instanceof TeamAdminRoleChangeError
    ) {
      res.status(409).json({ message: error.message });
      return;
    }

    next(error);
  }
}

export async function updateAdminUserRole(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const currentUserId = req.auth?.userId;
  if (!currentUserId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const userIdResult = adminUserIdValidator.safeParse(req.params.userId);
  if (!userIdResult.success) {
    res.status(400).json({ message: "Invalid user ID" });
    return;
  }

  const dataResult = updateAdminUserRoleValidator.safeParse(req.body);
  if (!dataResult.success) {
    res.status(400).json({
      message: "Invalid global role data",
      errors: z.flattenError(dataResult.error),
    });
    return;
  }

  try {
    const { user, notification } = await updateAdminUserRoleService(
      userIdResult.data,
      currentUserId,
      dataResult.data,
    );
    const io = req.app.get("io") as Server | undefined;
    if (io && notification) emitNotificationCreated(io, notification);
    res.status(200).json(user);
  } catch (error) {
    if (error instanceof AdminUserNotFoundError) {
      res.status(404).json({ message: error.message });
      return;
    }

    if (error instanceof AdminRoleManagementDeniedError) {
      res.status(403).json({ message: error.message });
      return;
    }

    if (
      error instanceof AdminSelfRoleChangeError ||
      error instanceof AdminPromotionRequiresRequestError ||
      error instanceof AdminRoleChangeConflictError ||
      error instanceof AdminRoleUnchangedError ||
      error instanceof LastAdminRequiredError ||
      error instanceof TeamAdminRoleChangeError
    ) {
      res.status(409).json({ message: error.message });
      return;
    }

    next(error);
  }
}

export async function getAdminUsers(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const result = adminUsersQueryValidator.safeParse(req.query);

  if (!result.success) {
    res.status(400).json({
      message: "Invalid Admin user filters",
      errors: z.flattenError(result.error),
    });
    return;
  }

  try {
    const response = await getAdminUsersService(result.data);
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
}

export async function getAdminUser(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const result = adminUserIdValidator.safeParse(req.params.userId);

  if (!result.success) {
    res.status(400).json({ message: "Invalid user ID" });
    return;
  }

  try {
    const user = await getUserByIdService(result.data);

    if (!user) {
      res.status(404).json({ message: "User not found" });
      return;
    }

    res.status(200).json(user);
  } catch (error) {
    next(error);
  }
}
