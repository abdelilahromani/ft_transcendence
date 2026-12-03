import { prisma } from "../utils/prisma";
import { Prisma } from "../generated/prisma/client";
import type {
  PlatformUsersQuery,
  UpdateProfileInput,
} from "../validators/user.validator";
import {
  runAccountMutation,
  deleteAccountInTransaction,
} from "./account-deletion.service";

export class UsernameAlreadyTakenError extends Error {
  constructor () {
    super("Username already taken");
    this.name = "UsernameAlreadyTakenError";
  }
}

export class UserNotFoundError extends Error {
  constructor () {
    super("User not found");
    this.name = "UserNotFoundError";
  }
}

export async function updateProfileService(
  userId: string,
  data: UpdateProfileInput
) {
  try {
    const updatedUser = await prisma.user.update({
      where: {
        id: userId
      },
      data: {
        username: data.username
      },
      select: {
        id: true,
        username: true,
        email: true,
        avatarUrl: true,
      }
    });
    return updatedUser;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") {
        throw new UsernameAlreadyTakenError();
      }
      
      if (error.code === "P2025") {
        throw new UserNotFoundError();
      }
    }

    throw error;
  }
}

export async function updateAvatarService(
  userId: string,
  avatarUrl: string
) {
  try {
    const updatedAvatar = await prisma.user.update({
      where: {
        id: userId
      },
      data: {
        avatarUrl
      },
      select: {
        id: true,
        username: true,
        email: true,
        avatarUrl: true
      }
    });

    return updatedAvatar;
  } catch (error) {
     if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        throw new UserNotFoundError();
      }
    }
    throw error;
  }
}

export async function getUserProfileService(userId: string) {
  const user = await prisma.user.findUnique({
    where: {
      id: userId
    },
    select: {
      id: true,
      username: true,
      avatarUrl: true
    }
  });

  if (!user) {
    throw new UserNotFoundError();
  }

  return user;
}

export function getPlatformUsersService(
  currentUserId: string,
  query: PlatformUsersQuery,
) {
  return prisma.user.findMany({
    where: {
      id: { not: currentUserId },
      ...(query.search
        ? {
            username: {
              contains: query.search,
              mode: "insensitive" as const,
            },
          }
        : {}),
    },
    orderBy: { username: "asc" },
    take: query.limit,
    select: {
      id: true,
      username: true,
      avatarUrl: true,
    },
  });
}

export async function deleteOwnAccountService(
  userId: string,
) {
  return runAccountMutation(async (tx) => {
    return deleteAccountInTransaction(tx, userId, null);
  });
}