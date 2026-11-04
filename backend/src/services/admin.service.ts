import { GlobalRole, TeamRole } from "../generated/prisma/enums";
import { Prisma } from "../generated/prisma/client";
import type { UpdateAdminUserInput } from "../validators/admin.validator";
import { UserAlreadyExistsError } from "./auth.service";
import { prisma } from "../utils/prisma";

export class AdminUserNotFoundError extends Error {
  constructor() {
    super("User not found");
    this.name = "AdminUserNotFoundError";
  }
}

export class LastAdminRequiredError extends Error {
  constructor() {
    super("The last admin cannot be demoted");
    this.name = "LastAdminRequiredError";
  }
}

export class TeamOwnerCannotBecomeGuestError extends Error {
  constructor() {
    super("Transfer team ownership before changing this user to guest");
    this.name = "TeamOwnerCannotBecomeGuestError";
  }
}

export class AdminSelfDeleteError extends Error {
  constructor() {
    super("Use the account settings to delete your own account");
    this.name = "AdminSelfDeleteError";
  }
}

export class LastAdminDeleteError extends Error {
  constructor() {
    super("The last admin cannot be deleted");
    this.name = "LastAdminDeleteError";
  }
}

export class TeamOwnerDeleteError extends Error {
  constructor() {
    super("Transfer team ownership before deleting this user");
    this.name = "TeamOwnerDeleteError";
  }
}

export async function deleteAdminUserService(
  userId: string,
  currentUserId: string,
) {
  await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: {
        globalRole: true,
        memberships: {
          where: { role: TeamRole.OWNER },
          select: { teamId: true },
          take: 1,
        },
      },
    });

    if (!user) {
      throw new AdminUserNotFoundError();
    }

    if (user.globalRole === GlobalRole.ADMIN) {
      const adminCount = await tx.user.count({
        where: { globalRole: GlobalRole.ADMIN },
      });

      if (adminCount === 1) {
        throw new LastAdminDeleteError();
      }
    }

    if (userId === currentUserId) {
      throw new AdminSelfDeleteError();
    }

    if (user.memberships.length > 0) {
      throw new TeamOwnerDeleteError();
    }

    await tx.user.delete({ where: { id: userId } });
  });
}

export async function updateAdminUserService(
  userId: string,
  data: UpdateAdminUserInput,
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { globalRole: true },
      });

      if (!user) {
        throw new AdminUserNotFoundError();
      }

      if (
        user.globalRole === GlobalRole.ADMIN &&
        data.globalRole !== undefined &&
        data.globalRole !== GlobalRole.ADMIN
      ) {
        const adminCount = await tx.user.count({
          where: { globalRole: GlobalRole.ADMIN },
        });

        if (adminCount === 1) {
          throw new LastAdminRequiredError();
        }
      }

      if (data.globalRole === GlobalRole.GUEST) {
        const ownedTeam = await tx.teamMember.findFirst({
          where: {
            userId,
            role: TeamRole.OWNER,
          },
          select: { teamId: true },
        });

        if (ownedTeam) {
          throw new TeamOwnerCannotBecomeGuestError();
        }
      }

      return tx.user.update({
        where: { id: userId },
        data,
        select: {
          id: true,
          username: true,
          email: true,
          avatarUrl: true,
          globalRole: true,
          createdAt: true,
        },
      });
    });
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

export async function getAdminUsersService() {
  return prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      username: true,
      email: true,
      avatarUrl: true,
      globalRole: true,
      createdAt: true,
    },
  });
}
