import { randomBytes, createHash } from "node:crypto";
import { prisma } from "../utils/prisma";
import { sendEmail } from "./email.service";

export class InvalidEmailVerificationTokenError extends Error {
  constructor() {
    super("Invalid or expired verification token");
    this.name = "InvalidEmailVerificationTokenError";
  }
}

export async function createEmailVerificationToken(
  userId: string
): Promise<string> {
  const token = randomBytes(32).toString("hex");

  const tokenHash = createHash("sha256")
    .update(token)
    .digest("hex");
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

  await prisma.emailVerificationToken.upsert({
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


export async function sendVerificationEmail(
  userId: string,
  email: string
): Promise<void> {
  const frontendUrl = process.env.FRONTEND_URL;

  if (!frontendUrl) {
    throw new Error("FRONTEND_URL is required");
  }

  const token = await createEmailVerificationToken(userId);

  const verificationUrl = new URL("/verify-email", frontendUrl);

  verificationUrl.searchParams.set("token", token);

  await sendEmail(
    email,
    "Verify your TeamRoom email",
    `
      <h2>Welcome to TeamRoom!</h2>

      <p>Click the link below to verify your email address.</p>

      <p>
        <a href="${verificationUrl.toString()}">
          Verify my email
        </a>
      </p>

      <p>This link expires in 1 hour.</p>

      <p>If you didn't create a TeamRoom account,
      you can ignore this email.</p>
    `
  );
}

export async function verifyEmailToken(
  token: string
): Promise<void> {
  if (!/^[a-f0-9]{64}$/.test(token)) {
    throw new InvalidEmailVerificationTokenError();
  }

  const tokenHash = createHash("sha256")
    .update(token)
    .digest("hex");

  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const record = await tx.emailVerificationToken.findUnique({
      where: { tokenHash },
    });

    if (!record) {
      throw new InvalidEmailVerificationTokenError();
    }

    const deleted = await tx.emailVerificationToken.deleteMany({
      where: {
        tokenHash,
        expiresAt: { gt: now },
      },
    });

    if (deleted.count !== 1) {
      throw new InvalidEmailVerificationTokenError();
    }

    await tx.user.update({
      where: { id: record.userId },
      data: {
        emailVerifiedAt: now,
      },
    });
  });
}


export async function resendVerificationEmail(
  email: string
): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (
    !user ||
    !user.emailVerificationRequired ||
    user.emailVerifiedAt
  ) {
    return;
  }

  const existingToken =
    await prisma.emailVerificationToken.findUnique({
      where: { userId: user.id },
    });

  if (
    existingToken &&
    Date.now() - existingToken.createdAt.getTime() < 60_000
  ) {
    return;
  }

  await sendVerificationEmail(user.id, user.email);
}
