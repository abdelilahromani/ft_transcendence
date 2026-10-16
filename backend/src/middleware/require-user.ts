import type { NextFunction, Request, Response } from "express";
import { z } from "zod";

const userIdSchema = z.string().uuid();

export function requireUser(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const result = userIdSchema.safeParse(req.header("x-user-id"));

  if (!result.success) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  res.locals.userId = result.data;
  next();
}
