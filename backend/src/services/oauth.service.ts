import { user42ProfileSchema, tokenResponseSchema } from "../validators/auth.validator"
import type { User42Profile } from "../validators/auth.validator";
import { prisma } from "../utils/prisma";
import { Prisma } from "../generated/prisma/client";
import { importIntraAvatar } from "../utils/import-intra-avatar";
import { deleteAvatar } from "../utils/delete-avatar";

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

export async function findOrCreate42User(profile: User42Profile, accessToken: string) {
  const intraId = String(profile.id);
  const intraAvatarUrl =
    profile.image?.link ??
    profile.image_url ??
    null;

  const existingUser = await prisma.user.findUnique({
    where: {
      intraId
    }
  });

  if (existingUser) {
    const currentAvatar = existingUser.avatarUrl;

    const needsAvatar =
      currentAvatar === null ||
      currentAvatar === "/avatars/default.svg" ||
      currentAvatar.startsWith("https://cdn.intra.42.fr/");

    if (!needsAvatar) {
      return existingUser;
    }

    const importedAvatar = intraAvatarUrl
      ? await importIntraAvatar(intraAvatarUrl, accessToken)
      : null;

    try {
      const updated = await prisma.user.updateMany({
        where: {
          id: existingUser.id,
          avatarUrl: currentAvatar,
        },
        data: {
          avatarUrl: importedAvatar ?? "/avatars/default.svg",
        },
      });

      if (updated.count === 0 && importedAvatar) {
        await deleteAvatar(importedAvatar);
      }
    } catch (error) {
      if (importedAvatar) {
        await deleteAvatar(importedAvatar).catch(() => {});
      }

      throw error;
    }

    return await prisma.user.findUniqueOrThrow({
      where: {
        id: existingUser.id,
      },
    });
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

  const importedAvatar = intraAvatarUrl
    ? await importIntraAvatar(intraAvatarUrl, accessToken)
    :null;

  try {
    const user = await prisma.user.create({
      data: {
        username: profile.login,
        email: profile.email,
        intraId,
        passwordHash: null,
        avatarUrl: importedAvatar ?? "/avatars/default.svg",
      }
    });
    return user;
  } catch (error) {
    if (importedAvatar) {
      await deleteAvatar(importedAvatar).catch(() => {});
    }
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