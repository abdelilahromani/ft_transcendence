import jwt from "jsonwebtoken";
import { prisma } from "../utils/prisma";
import { z } from "zod";

export async function issueSessionToken(userId: string, authVersion: number) {
  const exp = Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60;

  const session = await prisma.authSession.create({
    data: {
      userId,
      expiresAt: new Date(exp * 1000),
    },
    select: { id: true },
  });

  return jwt.sign(
    { userId, sessionId: session.id, authVersion, exp },
    process.env.JWT_SECRET!,
  );
}

const sessionClaimsSchema = z.object({
  userId: z.uuid(),
  sessionId: z.uuid(),
  authVersion: z.number().int().nonnegative(),
  exp: z.number().int().positive(),
});

export async function verifySessionToken(token: string) {
  let decoded: unknown;

  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET!);
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      return null;
    }
    throw error;
  }

  const claims = sessionClaimsSchema.safeParse(decoded);

  if (!claims.success) {
    return null;
  }

  const { userId, sessionId, authVersion, exp } = claims.data;

  const session = await prisma.authSession.findFirst({
    where: {
      id: sessionId,
      userId,
      expiresAt: { gt: new Date() },
      user: { is: { authVersion } },
    },
    select: { id: true },
  });

  return session ? { userId, sessionId, expiresAt: exp * 1000 } : null;
}