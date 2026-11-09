import type { Request, Response, NextFunction } from "express";
import type { Server } from "socket.io";
import { z } from "zod";

import {
  loginSchema,
  registerSchema,
} from "../validators/auth.validator";

import {
  registerService,
  loginService,
  UserAlreadyExistsError,
  InvalidCredentialsError,
  getCurrentUserService,
} from "../services/auth.service";
import { userRoom } from "../sockets/presence.socket";

export async function register(
  req: Request,
  res: Response, 
  next: NextFunction,
) {
  try {
    const result = registerSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        message: "Invalid user data",
        details: z.flattenError(result.error),
      });
    }

    const user = await registerService(
          result.data,
    );

    return res.status(201).json(user); 
  } catch (error) {
    if (error instanceof UserAlreadyExistsError) {
      return res.status(409).json({ message: error.message });
    }
    next(error);
  }
}

export async function login(
  req: Request,
  res: Response, 
  next: NextFunction,
) {
  try {
    const result = loginSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        message: "Invalid user data",
        details: z.flattenError(result.error),
      });
    }

    const session = await loginService(
          result.data,
    );
    res.cookie(
      "token", session.token,
      { 
        httpOnly: true,
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000,
        secure: process.env.NODE_ENV === "production"
      });
    return res.status(200).json(session.user); 
  } catch (error) {
    if (error instanceof InvalidCredentialsError) {
      return res.status(401).json({ message: error.message });
    }
    next(error);
  }
}

export async function me(
  req: Request,
  res: Response, 
  next: NextFunction,
) {
  try {
    const user = await getCurrentUserService(res.locals.userId);
    if (!user) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    return res.status(200).json(user); 
  } catch (error) {
    next(error);
  }
}

export function logout(
  req: Request,
  res: Response, 
) {
  const userId = req.auth?.userId;

  res.clearCookie("token", 
    { 
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production"
  });

  if (userId) {
    const io = req.app.get("io") as Server | undefined;
    io?.in(userRoom(userId)).disconnectSockets(true);
  }

  return res.status(204).send();
}
