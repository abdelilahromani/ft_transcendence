import { randomBytes } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

import {
  exchange42CodeForToken,
  get42UserProfile,
  findOrCreate42User,
  OAuthAccountConflictError
} from "../services/oauth.service.js";
import {
  oauthRegistrationContextSchema,
  type OAuthRegistrationContext,
} from "../validators/auth.validator.js";

const oauthContextCookieName = "ft_oauth_context";
const oauthContextPurpose = "42-oauth-registration" as const;
const oauthContextMaxAge = 10 * 60 * 1000;
const oauthCallbackPath = "/api/auth/42/callback";

type OAuthErrorCode =
  | "invalid_callback"
  | "invalid_state"
  | "account_conflict"
  | "unavailable"
  | "oauth_failed";

function redirectOAuthError(
  res: Response,
  code: OAuthErrorCode,
  status: number,
  message: string,
) {
  const frontendUrl = process.env.FRONTEND_URL;

  if (frontendUrl) {
    try {
      const loginUrl = new URL("/login", frontendUrl);
      loginUrl.searchParams.set("oauthError", code);
      return res.redirect(loginUrl.toString());
    } catch {
      // Fall back to JSON when FRONTEND_URL itself is invalid.
    }
  }

  return res.status(status).json({ message });
}

function clearOAuthContextCookie(res: Response) {
  res.clearCookie(oauthContextCookieName, {
    path: oauthCallbackPath,
  });
}

function readOAuthContext(
  encodedContext: unknown,
  secret: string,
): OAuthRegistrationContext | null {
  if (typeof encodedContext !== "string" || !encodedContext) {
    return null;
  }

  try {
    const decoded = jwt.verify(encodedContext, secret);
    const result = oauthRegistrationContextSchema.safeParse(decoded);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function start42OAuth(
  req: Request,
  res: Response
) {
  const clientId = process.env.FT_CLIENT_ID;
  const redirectUri = process.env.FT_REDIRECT_URI;
  const jwtSecret = process.env.JWT_SECRET;

  if (!clientId || !redirectUri || !jwtSecret) {
    return redirectOAuthError(
      res,
      "unavailable",
      500,
      "42 OAuth is not configured",
    );
  }

  const state = randomBytes(32).toString("hex");
  const context = jwt.sign(
    {
      purpose: oauthContextPurpose,
      state,
    },
    jwtSecret,
    { expiresIn: "10m" },
  );

  res.cookie(oauthContextCookieName, context, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: oauthContextMaxAge,
    path: oauthCallbackPath,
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
    const jwtSecret = process.env.JWT_SECRET;

    if (
      typeof code !== "string" ||
      code.length === 0 ||
      typeof state !== "string"
    ) {
      clearOAuthContextCookie(res);
      return redirectOAuthError(
        res,
        "invalid_callback",
        400,
        "Invalid OAuth callback parameters",
      );
    }

    if (!jwtSecret) {
      clearOAuthContextCookie(res);
      return redirectOAuthError(
        res,
        "unavailable",
        500,
        "42 OAuth is not configured",
      );
    }

    const oauthContext = readOAuthContext(
      req.cookies[oauthContextCookieName],
      jwtSecret,
    );

    if (
      !oauthContext ||
      state !== oauthContext.state
    ) {
      clearOAuthContextCookie(res);
      return redirectOAuthError(
        res,
        "invalid_state",
        400,
        "Invalid OAuth state",
      );
    }

    clearOAuthContextCookie(res);

    const accessToken = await exchange42CodeForToken(code);

    const profile = await get42UserProfile(accessToken);

    const user = await findOrCreate42User(profile, accessToken);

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
      clearOAuthContextCookie(res);
      return redirectOAuthError(
        res,
        "account_conflict",
        409,
        error.message,
      );
    }

    if (process.env.FRONTEND_URL) {
      console.error("42 OAuth callback failed", error);
      clearOAuthContextCookie(res);
      return redirectOAuthError(
        res,
        "oauth_failed",
        500,
        "42 OAuth failed",
      );
    }

    return next(error);
  }
}
