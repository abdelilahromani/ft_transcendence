import { ConversationType, GlobalRole } from "../generated/prisma/enums";
import { Prisma } from "../generated/prisma/client";
import type {
  AdminUsersQueryInput,
  UpdateAdminUserInput,
  UpdateAdminUserRoleInput,
} from "../validators/admin.validator";
import { UserAlreadyExistsError } from "./auth.service";
import { prisma } from "../utils/prisma";
import {
  canCreateTeams,
  canManagePlatformUsers,
  isSystemAdmin,
} from "./global-permission.service";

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

export class AdminUserNotFoundError extends Error {
  constructor() {
    super("User not found");
    this.name = "AdminUserNotFoundError";
  }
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

export class AdminSelfDeleteError extends Error {
  constructor() {
    super("Use the account settings to delete your own account");
    this.name = "AdminSelfDeleteError";
  }
}

export class LastAdminDeleteError extends Error {
  constructor() {
    super("The last System Admin cannot be deleted");
    this.name = "LastAdminDeleteError";
  }
}

export class TeamAdminDeleteError extends Error {
  constructor() {
    super("Delete this user's administered teams before deleting this user");
    this.name = "TeamAdminDeleteError";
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
  return runSystemAdminMutation(async (tx) => {
    const actor = await tx.user.findUnique({
      where: { id: currentUserId },
      select: { globalRole: true },
    });
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: {
        globalRole: true,
        avatarUrl: true,
        administeredTeams: {
          select: { id: true },
          take: 1,
        },
        sentFriends: {
          select: { receiverId: true },
        },
        receivedFriends: {
          select: { requestorId: true },
        },
        conversations: {
          where: {
            conversation: { type: ConversationType.DIRECT },
          },
          select: { conversationId: true },
        },
      },
    });

    if (!actor || !canManagePlatformUsers(actor.globalRole)) {
      throw new AdminRoleManagementDeniedError();
    }

    if (!user) {
      throw new AdminUserNotFoundError();
    }

    if (isSystemAdmin(user.globalRole)) {
      const adminCount = await tx.user.count({
        where: { globalRole: GlobalRole.SUPER_ADMIN },
      });

      if (adminCount === 1) {
        throw new LastAdminDeleteError();
      }
    }

    if (userId === currentUserId) {
      throw new AdminSelfDeleteError();
    }

    if (user.administeredTeams.length > 0) {
      throw new TeamAdminDeleteError();
    }

    const directConversationIds = user.conversations.map(
      (membership) => membership.conversationId,
    );

    if (directConversationIds.length > 0) {
      await tx.conversation.deleteMany({
        where: {
          id: { in: directConversationIds },
          type: ConversationType.DIRECT,
        },
      });
    }

    await tx.user.delete({ where: { id: userId } });

    return {
      avatarUrl: user.avatarUrl,
      affectedFriendIds: [
        ...new Set([
          ...user.sentFriends.map((friendship) => friendship.receiverId),
          ...user.receivedFriends.map((friendship) => friendship.requestorId),
        ]),
      ],
    };
  });
}

export async function updateAdminUserService(
  userId: string,
  data: UpdateAdminUserInput,
) {
  try {
    return await prisma.user.update({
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
  return runSystemAdminMutation(async (tx) => {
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

    return tx.user.findUniqueOrThrow({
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
  });
}

export async function getAdminUsersService(query: AdminUsersQueryInput) {
  const skip = (query.page - 1) * query.limit;
  const where: Prisma.UserWhereInput = {
    globalRole: query.globalRole,
    ...(query.search
      ? {
          OR: [
            {
              username: {
                contains: query.search,
                mode: "insensitive" as const,
              },
            },
            {
              email: {
                contains: query.search,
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
