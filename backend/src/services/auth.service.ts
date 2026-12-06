import argon2 from "argon2";
import { prisma } from "../utils/prisma";
import type { RegisterInput, LoginInput } from "../validators/auth.validator";
import { Prisma } from "../generated/prisma/client";
import { GlobalRole } from "../generated/prisma/enums";
import { sendVerificationEmail } from "./email-verification.service";
import { issueSessionToken } from "./auth-session.service";
const DUMMY_PASSWORD_HASH =
  "$argon2id$v=19$m=65536,p=4,t=3$kfJmXmu0Jb8HxScC8BRi9g$btbcrGJJtd8oMrglPnoBxtmh5bXhUvvZbaThsbmizYY";

export class UserAlreadyExistsError extends Error {
  constructor() {
    super("Username or email already in use");
    this.name = "UserAlreadyExistsError";
  }
}

export class InvalidCredentialsError extends Error {
  constructor() {
    super("Invalid email or password");
    this.name = "InvalidCredentialsError";
  }
}

export class EmailNotVerifiedError extends Error {
  constructor() {
    super("Please verify your email before signing in");
    this.name = "EmailNotVerifiedError";
  }
}

export async function registerService(data: RegisterInput) {
  const user = await prisma.user.findFirst({
    where: {
      OR: [{ username: data.username }, { email: data.email }],
    },
  });

  if (user) {
    throw new UserAlreadyExistsError();
  }

  const hash = await argon2.hash(data.password);
  try {
    const created = await prisma.user.create({
      data: {
        username: data.username,
        email: data.email,
        passwordHash: hash,
        globalRole: GlobalRole.USER,
        emailVerificationRequired: true,
      },
      select: {
        id: true,
        username: true,
        email: true,
        avatarUrl: true,
        globalRole: true,
        createdAt: true,
      },
    });
    try {
      await sendVerificationEmail(created.id, created.email);
    } catch {
      console.error("Failed to send verification email");
    }

    return created;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new UserAlreadyExistsError();
    }
    throw error;
  }
}

export async function loginService(data: LoginInput) {
  const user = await prisma.user.findUnique({
    where: {
      email: data.email,
    },
  });

  const passwordHash = user?.passwordHash;
  const ok = await argon2.verify(
    passwordHash ?? DUMMY_PASSWORD_HASH,
    data.password,
  );

  if (!user || !passwordHash || !ok) {
    throw new InvalidCredentialsError();
  }

  if (user.emailVerificationRequired && !user.emailVerifiedAt) {
    throw new EmailNotVerifiedError();
  }

  const token = await issueSessionToken(user.id, user.authVersion);

  return {
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      avatarUrl: user.avatarUrl,
      globalRole: user.globalRole,
      createdAt: user.createdAt,
    },
    token: token,
  };
}

export async function getCurrentUserService(userId: string) {
  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
    select: {
      id: true,
      username: true,
      email: true,
      avatarUrl: true,
      globalRole: true,
      createdAt: true,
    },
  });

  return user;
}
