import { randomBytes, createHash } from "node:crypto";
import argon2 from "argon2";
import { prisma } from "../utils/prisma";
import { sendEmail } from "./email.service";

export class InvalidPasswordResetTokenError extends Error {
  constructor() {
    super("Invalid or expired password reset token");
    this.name = "InvalidPasswordResetTokenError";
  }
}

export async function createPasswordResetToken(
  userId: string
): Promise<string> {
  const token = randomBytes(32).toString("hex");

  const tokenHash = createHash("sha256")
    .update(token)
    .digest("hex");

  const expiresAt = new Date(
    Date.now() + 15 * 60 * 1000
  );

  await prisma.passwordResetToken.upsert({
    where: {
      userId,
    },
    update: {
      tokenHash,
      expiresAt,
      createdAt: new Date(),
    },
    create: {
      userId,
      tokenHash,
      expiresAt,
    },
  });

  return token;
}


export async function resetPassword(
  token: string,
  newPassword: string,
): Promise<string> {
  if (!/^[a-f0-9]{64}$/.test(token)) {
    throw new InvalidPasswordResetTokenError();
  }

  const tokenHash = createHash("sha256").update(token).digest("hex");
  const passwordHash = await argon2.hash(newPassword);

  return prisma.$transaction(async (tx) => {
    const record = await tx.passwordResetToken.findUnique({
      where: { tokenHash },
    });

    if (!record) {
      throw new InvalidPasswordResetTokenError();
    }

    const deleted = await tx.passwordResetToken.deleteMany({
      where: {
        tokenHash,
        expiresAt: { gt: new Date() },
      },
    });

    if (deleted.count !== 1) {
      throw new InvalidPasswordResetTokenError();
    }

    await tx.user.update({
      where: { id: record.userId },
      data: {
        passwordHash,
        authVersion: { increment: 1 },
      },
    });

    await tx.authSession.deleteMany({
      where: { userId: record.userId },
    });

    return record.userId;
  });
}

export async function sendPasswordResetEmail(
  userId: string,
  email: string
): Promise<void> {
  const frontendUrl = process.env.FRONTEND_URL;

  if (!frontendUrl) {
    throw new Error("FRONTEND_URL is required");
  }

  const resetUrl = new URL("/reset-password", frontendUrl);

  const token = await createPasswordResetToken(userId);

  resetUrl.searchParams.set("token", token);

  await sendEmail(
    email,
    "Reset your TeamRoom password",
    `
      <h2>Reset your password</h2>

      <p>We received a request to reset your TeamRoom password.</p>

      <p>
        <a href="${resetUrl.toString()}">
          Reset my password
        </a>
      </p>

      <p>This link expires in 15 minutes.</p>

      <p>If you didn't request a password reset,
      you can safely ignore this email.</p>
    `
  );
}


export async function forgotPassword(
  email: string
): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      passwordHash: true,
      emailVerifiedAt: true,
      emailVerificationRequired: true,
    },
  });

  if (!user || !user.passwordHash) {
    return;
  }

  if (
    user.emailVerificationRequired &&
    !user.emailVerifiedAt
  ) {
    return;
  }

  const existingToken =
    await prisma.passwordResetToken.findUnique({
      where: { userId: user.id },
    });

  if (
    existingToken &&
    Date.now() - existingToken.createdAt.getTime() < 60_000
  ) {
    return;
  }

  await sendPasswordResetEmail(user.id, user.email);
}
