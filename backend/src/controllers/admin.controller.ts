import type { NextFunction, Request, Response } from "express";
import { getCurrentUserService as getUserByIdService } from "../services/auth.service";
import { getAdminUsersService } from "../services/admin.service";
import { adminUserIdValidator } from "../validators/admin.validator";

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
