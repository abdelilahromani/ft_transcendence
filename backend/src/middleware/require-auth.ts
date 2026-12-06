import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "../utils/prisma";

export function sessionUserId(token: unknown): string | null {
  if (typeof token !== "string" || !token) return null;
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET!);
    return typeof payload !== "string" && typeof payload.userId === "string"
      ? payload.userId
      : null;
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) return null;
    throw error;
  }
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = sessionUserId(req.cookies.token);
    if (!userId) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    req.auth = {
      userId,
      authType: "session",
    };

    const accountExists = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });

    if (!accountExists) {
      res.clearCookie("token", {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
      });
      res.status(401).json({
        message: "Authentication required",
      });
      return;
    }

    res.locals.userId = userId;
    next();
  } catch (error) {
    next(error);
  }
}
