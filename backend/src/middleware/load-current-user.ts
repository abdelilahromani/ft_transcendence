import type { NextFunction, Request, Response } from "express";
import { getCurrentUserService } from "../services/auth.service";

export async function loadCurrentUser(
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const user = await getCurrentUserService(res.locals.userId);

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
