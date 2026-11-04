import type { NextFunction, Request, Response } from "express";
import { getCurrentUserService } from "../services/auth.service";

export async function loadCurrentUser(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const userId = req.auth?.userId;

  if (!userId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  try {
    const user = await getCurrentUserService(userId);

    if (!user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    res.locals.globalRole = user.globalRole;
    next();
  } catch (error) {
    next(error);
  }
}
