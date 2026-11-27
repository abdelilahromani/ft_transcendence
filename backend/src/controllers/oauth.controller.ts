import { randomBytes } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

import {
  exchange42CodeForToken,
  get42UserProfile,
  findOrCreate42User,
  OAuthAccountConflictError
} from "../services/oauth.service.js";

export function start42OAuth(
  req: Request,
  res: Response
) {
  const clientId = process.env.FT_CLIENT_ID;
  const redirectUri = process.env.FT_REDIRECT_URI;

  if (!clientId || !redirectUri) {
    return res.status(500).json({
      message: "42 OAuth is not configured"
    });
  }

  const state = randomBytes(32).toString("hex");

  res.cookie("ft_oauth_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 10 * 60 * 1000,
    path: "/api/auth/42/callback"
  });

  const url = new URL("https://api.intra.42.fr/oauth/authorize");

  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "public");
  url.searchParams.set("state", state);

  return res.redirect(url.toString());
}

export async function callback42OAuth(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const code = req.query.code;
    const state = req.query.state;
    const savedState = req.cookies.ft_oauth_state;

    if (
      typeof code !== "string" ||
      code.length === 0 ||
      typeof state !== "string"
    ) {
      return res.status(400).json({
        message: "Invalid OAuth callback parameters"
      });
    }

    if (
      typeof savedState !== "string" ||
      !savedState ||
      state !== savedState
    ) {
      return res.status(400).json({
        message: "Invalid OAuth state"
      });
    }

    res.clearCookie("ft_oauth_state", {
      path: "/api/auth/42/callback"
    });

    const accessToken = await exchange42CodeForToken(code);

    const profile = await get42UserProfile(accessToken);

    const user = await findOrCreate42User(profile, accessToken);;

    const token = jwt.sign(
      { userId: user.id },
      process.env.JWT_SECRET!,
      { expiresIn: "7d" }
    );

    res.cookie("token", token, {
      httpOnly: true,
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
      secure: process.env.NODE_ENV === "production"
    });

    const frontendUrl = process.env.FRONTEND_URL;

    if (!frontendUrl) {
      throw new Error("Frontend URL is not configured");
    }

    return res.redirect(
      new URL("/app", frontendUrl).toString()
    );
    
  } catch (error) {
    if (error instanceof OAuthAccountConflictError) {
      return res.status(409).json({
        message: error.message
      });
    }

    next(error);
  }
}