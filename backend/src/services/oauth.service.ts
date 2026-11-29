import { user42ProfileSchema, tokenResponseSchema } from "../validators/auth.validator"
import type { User42Profile } from "../validators/auth.validator";
import { prisma } from "../utils/prisma";
import { Prisma } from "../generated/prisma/client";
import { GlobalRole } from "../generated/prisma/enums";

export class OAuthAccountConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OAuthAccountConflictError";
  }
}

export async function exchange42CodeForToken(code: string) {
  const clientId = process.env.FT_CLIENT_ID;
  const clientSecret = process.env.FT_CLIENT_SECRET;
  const redirectUri = process.env.FT_REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error("42 OAuth environment variables are missing");
  }

  const params = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: clientId,
    client_secret: clientSecret,
    code,
    redirect_uri: redirectUri
  });

  const response = await fetch(
    "https://api.intra.42.fr/oauth/token",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: params
    }
  );

  if (!response.ok) {
    throw new Error("Failed to exchange 42 authorization code");
  }

  const data = await response.json();

  const result = tokenResponseSchema.safeParse(data);

  if (!result.success) {
    throw new Error("Invalid OAuth token response");
  }

  return result.data.access_token;
}

export async function get42UserProfile(accessToken: string) {
  const response = await fetch(
    "https://api.intra.42.fr/v2/me",
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    }
  );

  if (!response.ok) {
    throw new Error("Failed to fetch 42 user profile");
  }

  const data = await response.json();

  const result = user42ProfileSchema.safeParse(data);

  if (!result.success) {
    throw new Error("Invalid 42 user profile response");
  }

  return result.data;
}

export async function findOrCreate42User(
  profile: User42Profile,
) {
  const intraId = String(profile.id);

  const existingUser = await prisma.user.findUnique({
    where: {
      intraId
    }
  });

  if (existingUser) {
    // Signing in to an existing account must never replace its stored role.
    return existingUser;
  }

  const existingEmail = await prisma.user.findUnique({
    where: {
      email: profile.email
    }
  });

  if (existingEmail) {
    throw new OAuthAccountConflictError(
      "Email already belongs to another account"
    );
  }

  const existingUsername = await prisma.user.findUnique({
    where: {
      username: profile.login
    }
  });

  if (existingUsername) {
    throw new OAuthAccountConflictError(
      "Username already taken"
    );
  }

  try {
    const user = await prisma.user.create({
      data: {
        username: profile.login,
        email: profile.email,
        intraId,
        passwordHash: null,
        globalRole: GlobalRole.USER,
      }
    });
    return user;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const existingUser = await prisma.user.findUnique({
        where: { intraId }
      });

      if (existingUser) {
        return existingUser;
      }

      throw new OAuthAccountConflictError(
        "Email or username already taken"
      );
    }

    throw error;
  }

}
