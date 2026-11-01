import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import {
  getCurrentUserService as getUserByIdService,
  UserAlreadyExistsError,
} from "../services/auth.service";
import {
  AdminSelfDeleteError,
  AdminUserNotFoundError,
  deleteAdminUserService,
  getAdminUsersService,
  LastAdminDeleteError,
  LastAdminRequiredError,
  TeamOwnerDeleteError,
  TeamOwnerCannotBecomeGuestError,
  updateAdminUserService,
} from "../services/admin.service";
import {
  adminUserIdValidator,
  updateAdminUserValidator,
} from "../validators/admin.validator";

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
    await deleteAdminUserService(result.data, currentUserId);
    res.status(204).send();
  } catch (error) {
    if (error instanceof AdminUserNotFoundError) {
      res.status(404).json({ message: error.message });
      return;
    }

    if (
      error instanceof AdminSelfDeleteError ||
      error instanceof LastAdminDeleteError ||
      error instanceof TeamOwnerDeleteError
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
    const user = await updateAdminUserService(
      userIdResult.data,
      dataResult.data,
    );
    res.status(200).json(user);
  } catch (error) {
    if (error instanceof AdminUserNotFoundError) {
      res.status(404).json({ message: error.message });
      return;
    }

    if (
      error instanceof UserAlreadyExistsError ||
      error instanceof LastAdminRequiredError ||
      error instanceof TeamOwnerCannotBecomeGuestError
    ) {
      res.status(409).json({ message: error.message });
      return;
    }

    next(error);
  }
}

export async function getAdminUsers(
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const users = await getAdminUsersService();
    res.status(200).json({ users });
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
