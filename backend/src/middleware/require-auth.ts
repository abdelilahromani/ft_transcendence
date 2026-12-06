import type { NextFunction, Request, Response } from "express";
import { verifySessionToken } from "../services/auth-session.service";

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const token = req.cookies?.token;

  if (typeof token !== "string" || !token) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  try {
    const session = await verifySessionToken(token);

    if (!session) {
      res.clearCookie("token", {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
      });
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    req.auth = {
      userId: session.userId,
      sessionId: session.sessionId,
      authType: "session",
    };
    res.locals.userId = session.userId;
    next();
  } catch (error) {
    next(error);
  }
}