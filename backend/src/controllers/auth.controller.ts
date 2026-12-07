import type { Request, Response, NextFunction } from "express";
import { prisma } from "../utils/prisma";
import {
  forgotPassword,
  resetPassword,
  InvalidPasswordResetTokenError,
} from "../services/password-reset.service";
import type { Server } from "socket.io";
import { z } from "zod";
import {
  verifyEmailToken,
  InvalidEmailVerificationTokenError,
  resendVerificationEmail,
} from "../services/email-verification.service";

import { loginSchema, registerSchema } from "../validators/auth.validator";

import {
  registerService,
  loginService,
  UserAlreadyExistsError,
  InvalidCredentialsError,
  getCurrentUserService,
  EmailNotVerifiedError,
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

    const user = await registerService(result.data);

    return res.status(201).json(user);
  } catch (error) {
    if (error instanceof UserAlreadyExistsError) {
      return res.status(409).json({ message: error.message });
    }
    next(error);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const result = loginSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        message: "Invalid user data",
        details: z.flattenError(result.error),
      });
    }

    const session = await loginService(result.data);
    res.cookie("token", session.token, {
      httpOnly: true,
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
      secure: process.env.NODE_ENV === "production",
    });
    return res.status(200).json(session.user);
  } catch (error) {
    if (error instanceof InvalidCredentialsError) {
      return res.status(401).json({ message: error.message });
    }
    if (error instanceof EmailNotVerifiedError) {
      return res.status(403).json({
        message: error.message,
      });
    }
    next(error);
  }
}

export async function me(_req: Request, res: Response, next: NextFunction) {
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

export async function logout(req: Request, res: Response) {
  const userId = req.auth?.userId;
  const sessionId = req.auth?.sessionId;

  if (!userId || !sessionId) {
    return res.status(401).json({ message: "Authentication required" });
  }

  await prisma.authSession.deleteMany({
    where: { id: sessionId, userId },
  });

  res.clearCookie("token", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });

  const io = req.app.get("io") as Server | undefined;
  io?.in(`session:${sessionId}`).disconnectSockets(true);

  return res.status(204).send();
}

export async function verifyEmail(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const result = z
      .object({
        token: z.string().regex(/^[a-f0-9]{64}$/),
      })
      .safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        message: "Invalid verification token",
      });
    }

    await verifyEmailToken(result.data.token);

    return res.status(200).json({
      message: "Email verified successfully",
    });
  } catch (error) {
    if (error instanceof InvalidEmailVerificationTokenError) {
      return res.status(400).json({
        message: error.message,
      });
    }

    next(error);
  }
}

export async function resendVerification(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const result = z
    .object({
      email: z.email("Please enter a valid email address"),
    })
    .safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      message: "Invalid email address",
      details: z.flattenError(result.error),
    });
  }

  try {
    await resendVerificationEmail(result.data.email);

    return res.status(200).json({
      message:
        "If this account needs verification, a new email will be sent if eligible.",
    });
  } catch (error) {
    next(error);
  }
}

export function requestPasswordReset(req: Request, res: Response) {
  const result = z
    .object({
      email: z.email("Please enter a valid email address"),
    })
    .safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      message: "Invalid email address",
      details: z.flattenError(result.error),
    });
  }

  res.status(200).json({
    message:
      "If an eligible account exists, a password reset link will be sent.",
  });

  void forgotPassword(result.data.email).catch(() => {
    console.error("Password reset request failed");
  });
}

export async function resetPasswordController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const result = z
    .object({
      token: z.string().regex(/^[a-f0-9]{64}$/),
      newPassword: registerSchema.shape.password,
    })
    .safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      message: "Invalid token or password",
      details: z.flattenError(result.error),
    });
  }

  try {
    const userId = await resetPassword(
      result.data.token,
      result.data.newPassword,
    );

    const io = req.app.get("io") as Server | undefined;
    io?.in(userRoom(userId)).disconnectSockets(true);

    return res.status(200).json({
      message: "Password reset successfully",
    });
  } catch (error) {
    if (error instanceof InvalidPasswordResetTokenError) {
      return res.status(400).json({
        message: error.message,
      });
    }

    next(error);
  }
}
