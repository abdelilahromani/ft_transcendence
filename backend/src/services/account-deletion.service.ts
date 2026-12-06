import {
  ConversationType,
  GlobalRole,
  RequestStatus,
} from "../generated/prisma/enums";
import { Prisma } from "../generated/prisma/client";
import { prisma } from "../utils/prisma";
import { isSystemAdmin } from "./global-permission.service";
import { createNotificationService } from "./notification.service";

export class AdminUserNotFoundError extends Error {
  constructor() {
    super("User not found");
    this.name = "AdminUserNotFoundError";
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

export async function runAccountMutation<T>(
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

  throw new Error("Account mutation retry limit exceeded");
}

export async function deleteAccountInTransaction(
  tx: Prisma.TransactionClient,
  userId: string,
  actorId: string | null,
) {
  const user = await tx.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      username: true,
      globalRole: true,
      avatarUrl: true,

      administeredTeams: {
        select: { id: true },
        take: 1,
      },

      memberships: { select: { teamId: true } },

      conversations: {
        where: {
          conversation: {
            type: ConversationType.DIRECT,
          },
        },
        select: { conversationId: true },
      },
    },
  });

  if (!user) {
    throw new AdminUserNotFoundError();
  }

  if (isSystemAdmin(user.globalRole)) {
    const adminCount = await tx.user.count({
      where: {
        globalRole: GlobalRole.SUPER_ADMIN,
      },
    });

    if (adminCount === 1) {
      throw new LastAdminDeleteError();
    }
  }

  if (actorId === user.id) {
    throw new AdminSelfDeleteError();
  }

  if (user.administeredTeams.length > 0) {
    throw new TeamAdminDeleteError();
  }

  const directConversationIds = user.conversations.map(
    (membership) => membership.conversationId,
  );

  const friendships = await tx.friendship.findMany({
    where: { OR: [{ requestorId: user.id }, { receiverId: user.id }] },
    select: { id: true, requestorId: true, receiverId: true, status: true },
  });
  const peerId = (friendship: (typeof friendships)[number]) =>
    friendship.requestorId === user.id ? friendship.receiverId : friendship.requestorId;
  const affectedFriendIds = [...new Set(friendships.map(peerId))];
  const acceptedFriendIds = [...new Set(
    friendships.filter(({ status }) => status === RequestStatus.ACCEPTED).map(peerId),
  )];
  const invitations = await tx.teamInvitation.findMany({
    where: { OR: [{ inviterId: user.id }, { inviteeId: user.id }] },
    select: { teamId: true, inviteeId: true },
  });

  // Capture the audience before deletion removes the memberships and direct chats.
  const teamIds = user.memberships.map(({ teamId }) => teamId);
  const recipients = await tx.user.findMany({
    where: {
      id: { not: userId },
      OR: [
        { globalRole: GlobalRole.SUPER_ADMIN },
        { id: { in: acceptedFriendIds } },
        { administeredTeams: { some: { id: { in: teamIds } } } },
        { memberships: { some: { teamId: { in: teamIds } } } },
        { conversations: { some: { conversationId: { in: directConversationIds } } } },
      ],
    },
    select: { id: true },
  });

  if (directConversationIds.length > 0) {
    await tx.conversation.deleteMany({
      where: {
        id: { in: directConversationIds },
        type: ConversationType.DIRECT,
      },
    });
  }

  await tx.user.delete({
    where: { id: userId },
  });

  const notifications = [];

  for (const friendId of acceptedFriendIds) {
    notifications.push(
      await createNotificationService(
        {
          recipientId: friendId,
          actorId,
          eventType: "FRIEND_ACCOUNT_DELETED",
          title: "Friend account removed",
          body: `${user.username}'s account was removed.`,
          targetPath: "/app/people",
        },
        tx,
      ),
    );
  }

  return {
    userId: user.id,
    pendingFriendships: friendships.filter(({ status }) => status === RequestStatus.WAITING),
    invitations,
    avatarUrl: user.avatarUrl,
    affectedFriendIds,
    deletionRecipientIds: recipients.map(({ id }) => id),
    notifications,
  };
}