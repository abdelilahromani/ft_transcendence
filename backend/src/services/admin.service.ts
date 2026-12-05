import { ConversationType, GlobalRole, RequestStatus } from "../generated/prisma/enums";
import { Prisma } from "../generated/prisma/client";
import type {
  AdminUsersQueryInput,
  UpdateAdminUserInput,
  UpdateAdminUserRoleInput,
} from "../validators/admin.validator";
import { UserAlreadyExistsError } from "./auth.service";
import { prisma } from "../utils/prisma";
import { escapeLikePattern } from "../utils/escape-like-pattern";
import {
  canCreateTeams,
  canManagePlatformUsers,
  isSystemAdmin,
} from "./global-permission.service";
import { createNotificationService } from "./notification.service";

import {
  AdminUserNotFoundError,
  runAccountMutation,
  deleteAccountInTransaction,
} from "./account-deletion.service";

export {
  AdminUserNotFoundError,
  AdminSelfDeleteError,
  LastAdminDeleteError,
  TeamAdminDeleteError,
} from "./account-deletion.service";

async function runSystemAdminMutation<T>(
  operation: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await prisma.$transaction(operation, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      const shouldRetry =
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2034" &&
        attempt < maxAttempts;

      if (!shouldRetry) {
        throw error;
      }
    }
  }

  throw new Error("System Admin mutation retry limit exceeded");
}

export class LastAdminRequiredError extends Error {
  constructor() {
    super("The last System Admin cannot be demoted");
    this.name = "LastAdminRequiredError";
  }
}

export class TeamAdminRoleChangeError extends Error {
  constructor() {
    super("Delete this user's administered teams before changing their global role");
    this.name = "TeamAdminRoleChangeError";
  }
}

export class AdminRoleManagementDeniedError extends Error {
  constructor() {
    super("Only System Admins can manage global roles");
    this.name = "AdminRoleManagementDeniedError";
  }
}

export class AdminSelfRoleChangeError extends Error {
  constructor() {
    super("You cannot change your own global role");
    this.name = "AdminSelfRoleChangeError";
  }
}

export class AdminPromotionRequiresRequestError extends Error {
  constructor() {
    super("Admin promotion requires an approved Admin access request");
    this.name = "AdminPromotionRequiresRequestError";
  }
}

export class AdminRoleUnchangedError extends Error {
  constructor() {
    super("User already has this global role");
    this.name = "AdminRoleUnchangedError";
  }
}

export class AdminRoleChangeConflictError extends Error {
  constructor() {
    super("The user's global role changed during this request");
    this.name = "AdminRoleChangeConflictError";
  }
}

export async function deleteAdminUserService(
  userId: string,
  currentUserId: string,
) {
  return runAccountMutation(async (tx) => {
    const actor = await tx.user.findUnique({
      where: { id: currentUserId },
      select: { globalRole: true },
    });

    if (!actor || !canManagePlatformUsers(actor.globalRole)) {
      throw new AdminRoleManagementDeniedError();
    }

    return deleteAccountInTransaction(
      tx,
      userId,
      currentUserId,
    );
  });
}

export async function updateAdminUserService(
  userId: string,
  currentUserId: string,
  data: UpdateAdminUserInput,
) {
  try {
    return await prisma.$transaction(async (tx) => {
      // Keep retries from creating another notification for the same values.
      const updated = await tx.user.updateMany({
        where: { id: userId, NOT: data },
        data,
      });
      const user = await tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: {
          id: true,
          username: true,
          email: true,
          avatarUrl: true,
          globalRole: true,
          createdAt: true,
        },
      });
      const notification = updated.count > 0 && userId !== currentUserId
        ? await createNotificationService(
            {
              recipientId: userId,
              actorId: currentUserId,
              eventType: "ACCOUNT_UPDATED_BY_ADMIN",
              title: "Account details updated",
              body: "A System Admin updated your account details.",
              targetPath: "/app/profile",
            },
            tx,
          )
        : null;
      return { user, notification };
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new UserAlreadyExistsError();
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw new AdminUserNotFoundError();
    }

    throw error;
  }
}

export async function updateAdminUserRoleService(
  userId: string,
  currentUserId: string,
  data: UpdateAdminUserRoleInput,
) {
  return runAccountMutation(async (tx) => {
    const actor = await tx.user.findUnique({
      where: { id: currentUserId },
      select: { globalRole: true },
    });
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: {
        globalRole: true,
        administeredTeams: {
          select: { id: true },
          take: 1,
        },
      },
    });

    if (!actor || !canManagePlatformUsers(actor.globalRole)) {
      throw new AdminRoleManagementDeniedError();
    }

    if (!user) {
      throw new AdminUserNotFoundError();
    }

    if (user.globalRole === data.globalRole) {
      throw new AdminRoleUnchangedError();
    }

    if (
      data.globalRole === GlobalRole.ADMIN &&
      user.globalRole !== GlobalRole.ADMIN &&
      user.globalRole !== GlobalRole.SUPER_ADMIN
    ) {
      throw new AdminPromotionRequiresRequestError();
    }

    if (isSystemAdmin(user.globalRole)) {
      const adminCount = await tx.user.count({
        where: { globalRole: GlobalRole.SUPER_ADMIN },
      });

      if (adminCount <= 1) {
        throw new LastAdminRequiredError();
      }

      if (userId === currentUserId) {
        throw new AdminSelfRoleChangeError();
      }

    }

    if (
      user.administeredTeams.length > 0 &&
      !canCreateTeams(data.globalRole)
    ) {
      throw new TeamAdminRoleChangeError();
    }

    const changed = await tx.user.updateMany({
      where: {
        id: userId,
        globalRole: user.globalRole,
      },
      data: {
        globalRole: data.globalRole,
      },
    });

    if (changed.count !== 1) {
      throw new AdminRoleChangeConflictError();
    }

    const updatedUser = await tx.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        email: true,
        avatarUrl: true,
        globalRole: true,
        createdAt: true,
      },
    });
    const notification = userId !== currentUserId
      ? await createNotificationService(
          {
            recipientId: userId,
            actorId: currentUserId,
            eventType: "GLOBAL_ROLE_UPDATED",
            title: "Account role changed",
            body: `Your account role is now ${data.globalRole}.`,
            targetPath: "/app/profile",
          },
          tx,
        )
      : null;
    return { user: updatedUser, notification };
  });
}

export async function getAdminUsersService(query: AdminUsersQueryInput) {
  const skip = (query.page - 1) * query.limit;
  const search = query.search ? escapeLikePattern(query.search) : undefined;
  const where: Prisma.UserWhereInput = {
    globalRole: query.globalRole,
    ...(search
      ? {
          OR: [
            {
              username: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
            {
              email: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
          ],
        }
      : {}),
  };

  const orderBy = {
    [query.sort]: query.order,
  } satisfies Prisma.UserOrderByWithRelationInput;

  const [users, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      orderBy: [orderBy, { id: "asc" }],
      skip,
      take: query.limit,
      select: {
        id: true,
        username: true,
        email: true,
        avatarUrl: true,
        globalRole: true,
        createdAt: true,
      },
    }),
    prisma.user.count({ where }),
  ]);

  return {
    users,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}
