import type { Prisma } from "../generated/prisma/client";
import { prisma } from "../utils/prisma";

export type CreateNotificationInput = {
  recipientId: string;
  actorId?: string | null;
  eventType: string;
  title: string;
  body: string;
  targetPath?: string | null;
};

export function createNotificationService(
  input: CreateNotificationInput,
  db: Prisma.TransactionClient = prisma,
) {
  return db.notification.create({
    data: {
      recipientId: input.recipientId,
      actorId: input.actorId ?? null,
      eventType: input.eventType,
      title: input.title,
      body: input.body,
      targetPath: input.targetPath ?? null,
    },
  });
}

export async function listNotificationsService(userId: string, page: number) {
  const limit = 50;
  // These actions have their own live inbox or review queue.
  const visibleNotifications = {
    recipientId: userId,
    eventType: {
      notIn: [
        "TEAM_INVITATION_CREATED",
        "ADMIN_ACCESS_REQUESTED",
        "ADMIN_ACCESS_CANCELED",
      ],
    },
  };
  const [notifications, unreadCount, total] = await prisma.$transaction([
    prisma.notification.findMany({
      where: visibleNotifications,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.notification.count({
      where: { ...visibleNotifications, readAt: null },
    }),
    prisma.notification.count({ where: visibleNotifications }),
  ]);

  return {
    notifications,
    unreadCount,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

export function resolveFriendRequestNotificationService(
  recipientId: string,
  actorId: string,
  requestCreatedAt: Date,
  db: Prisma.TransactionClient,
) {
  return db.notification.updateMany({
    where: {
      recipientId,
      actorId,
      eventType: "FRIEND_REQUEST_CREATED",
      readAt: null,
      createdAt: { gte: requestCreatedAt },
    },
    data: { readAt: new Date() },
  });
}

export async function markNotificationReadService(
  userId: string,
  notificationId: string,
): Promise<boolean> {
  const updated = await prisma.notification.updateMany({
    where: {
      id: notificationId,
      recipientId: userId,
      readAt: null,
    },
    data: { readAt: new Date() },
  });

  if (updated.count > 0) return true;

  const ownedNotification = await prisma.notification.findFirst({
    where: { id: notificationId, recipientId: userId },
    select: { id: true },
  });

  return ownedNotification !== null;
}
