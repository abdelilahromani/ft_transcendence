import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";

export function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const token = req.cookies.token;

  if (!token) {
    res.status(401).json({
      message: "Authentication required",
    });
    return;
  }

  try {
    const payload = jwt.verify(
      token,
      process.env.JWT_SECRET!,
    );

    if (
      typeof payload === "string" ||
      typeof payload.userId !== "string"
    ) {
      res.status(401).json({
        message: "Authentication required",
      });
      return;
    }

    req.auth = {
      userId: payload.userId,
      authType: "session",
    };

    res.locals.userId = payload.userId;
    next();
  } catch {
    res.status(401).json({
      message: "Authentication required",
    });
  }
}
