import { prisma } from "../utils/prisma";
import { Prisma } from "../generated/prisma/client";
import {
  createNotificationService,
  resolveFriendRequestNotificationService,
} from "./notification.service";

export class CannotFriendYourselfError extends Error {
  constructor () {
    super("Cannot friend yourself");
    this.name = "CannotFriendYourselfError";
  }
}

export class ReceiverNotFoundError extends Error {
  constructor () {
    super("Receiver not found");
    this.name = "ReceiverNotFoundError";
  }
}

export class FriendRequestAlreadyExistsError extends Error {
  constructor() {
    super("Friend request already exists");
    this.name = "FriendRequestAlreadyExistsError";
  }
}

export class AlreadyFriendsError extends Error {
  constructor() {
    super("Users are already friends");
    this.name = "AlreadyFriendsError";
  }
}

export class FriendRequestNotFoundError extends Error {
  constructor() {
    super("Friend request not found");
    this.name = "FriendRequestNotFoundError";
  }
}

export class NotRequestReceiverError extends Error {
  constructor() {
    super("You are not the receiver of this friend request");
    this.name = "NotRequestReceiverError";
  }
}

export class FriendRequestNotPendingError extends Error {
  constructor() {
    super("Friend request is not pending");
    this.name = "FriendRequestNotPendingError";
  }
}

export class FriendNotFoundError extends Error {
  constructor() {
    super("Friendship not found");
    this.name = "FriendNotFoundError";
  }
}

export class NotRequestSenderError extends Error {
  constructor() {
    super("You are not the sender of this friend request");
    this.name = "NotRequestSenderError";
  }
}

export async function sendFriendRequestService(
  senderId: string,
  receiverId: string
) {
  if (senderId === receiverId) {
      throw new CannotFriendYourselfError();
  }
  const receiver = await prisma.user.findUnique({ where: {
      id: receiverId,
  }});

  if (!receiver) {
    throw new ReceiverNotFoundError();
  }
  const existingFriendship = await prisma.friendship.findFirst({
    where: {
      OR: [
        { requestorId: senderId, receiverId: receiverId },
        { requestorId: receiverId, receiverId: senderId }
      ]
    }
  });

  if (existingFriendship?.status === "WAITING") {
    throw new FriendRequestAlreadyExistsError();
  }
  
  if (existingFriendship?.status === "ACCEPTED") {
    throw new AlreadyFriendsError();
  }
  try {
    return await prisma.$transaction(async (tx) => {
      const friendship = await tx.friendship.create({
        data: {
          requestorId: senderId,
          receiverId,
        },
      });
      const notification = await createNotificationService(
        {
          recipientId: receiverId,
          actorId: senderId,
          eventType: "FRIEND_REQUEST_CREATED",
          title: "Friend request",
          body: "You received a friend request.",
          targetPath: "/app/people",
        },
        tx,
      );
      return { ...friendship, notification };
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new FriendRequestAlreadyExistsError();
    }
    throw error;
  }
}

export async function acceptFriendRequestService(
  receiverId: string,
  friendshipId: string
) {
  const friendship = await prisma.friendship.findUnique({
    where: {
      id: friendshipId
    }
  });

  if (!friendship) {
    throw new FriendRequestNotFoundError();
  }

  if (friendship.receiverId !== receiverId) {
    throw new NotRequestReceiverError();
  }

  if (friendship.status !== "WAITING") {
    throw new FriendRequestNotPendingError();
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const updatedFriendship = await tx.friendship.update({
        where: { id: friendshipId, receiverId, status: "WAITING" },
        data: { status: "ACCEPTED" },
      });
      await resolveFriendRequestNotificationService(
        receiverId,
        updatedFriendship.requestorId,
        updatedFriendship.createdAt,
        tx,
      );
      const notification = await createNotificationService(
        {
          recipientId: updatedFriendship.requestorId,
          actorId: receiverId,
          eventType: "FRIEND_REQUEST_ACCEPTED",
          title: "Friend request accepted",
          body: "Your friend request was accepted.",
          targetPath: "/app/people",
        },
        tx,
      );
      return { ...updatedFriendship, notification };
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw new FriendRequestNotPendingError();
    }

    throw error;
  }

}

export async function rejectFriendRequestService(
  receiverId: string,
  friendshipId: string
) {
  const friendship = await prisma.friendship.findUnique({
    where: {
      id: friendshipId
    }
  });
  if (!friendship) {
    throw new FriendRequestNotFoundError();
  }
  if (friendship.receiverId !== receiverId) {
    throw new NotRequestReceiverError();
  }
  if (friendship.status !== "WAITING") {
    throw new FriendRequestNotPendingError();
  }
  try {
    return await prisma.$transaction(async (tx) => {
      const deletedFriendship = await tx.friendship.delete({
        where: { id: friendshipId, receiverId, status: "WAITING" },
      });
      await resolveFriendRequestNotificationService(
        receiverId,
        deletedFriendship.requestorId,
        deletedFriendship.createdAt,
        tx,
      );
      const notification = await createNotificationService(
        {
          recipientId: deletedFriendship.requestorId,
          actorId: receiverId,
          eventType: "FRIEND_REQUEST_REJECTED",
          title: "Friend request declined",
          body: "Your friend request was declined.",
          targetPath: "/app/people",
        },
        tx,
      );
      return { ...deletedFriendship, notification };
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw new FriendRequestNotPendingError();
    }

    throw error;
  }
}

export async function getFriendsService(userId: string) {
  const friendships = await prisma.friendship.findMany({
    where: {
      status: "ACCEPTED",
      OR: [
        { requestorId: userId },
        { receiverId: userId }
      ]
    },
    include: {
      requestor: {
        select: {
          id: true,
          username: true,
          avatarUrl: true
        }
      },
      receiver: {
        select: {
          id: true,
          username: true,
          avatarUrl: true
        }
      }
    }
  });

  const friends = friendships.map((friendship) => {
    if (friendship.requestorId === userId) {
      return friendship.receiver;
    }

    return friendship.requestor;
  });

  return friends;
}

export async function removeFriendService(
  userId: string,
  friendId: string
) {
  const friendship = await prisma.friendship.findFirst({
    where: {
      status: "ACCEPTED",
      OR: [
        {
          requestorId: userId,
          receiverId: friendId
        },
        {
          requestorId: friendId,
          receiverId: userId
        }
      ]
    }
  });

  if (!friendship) {
    throw new FriendNotFoundError();
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const deletedFriendship = await tx.friendship.delete({
        where: { id: friendship.id, status: "ACCEPTED" },
      });
      const notification = await createNotificationService(
        {
          recipientId: friendId,
          actorId: userId,
          eventType: "FRIEND_REMOVED",
          title: "Friend removed",
          body: "Someone removed you from their friends list.",
          targetPath: "/app/people",
        },
        tx,
      );
      return { ...deletedFriendship, notification };
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw new FriendNotFoundError();
    }

    throw error;
  }

}

export async function getPendingFriendRequestsService(userId: string) {
  const requests = await prisma.friendship.findMany({
    where: {
      receiverId: userId,
      status: "WAITING"
    },
    include: {
      requestor: {
        select: {
          id: true,
          username: true,
          avatarUrl: true
        }
      }
    },
    orderBy: {
      createdAt: "desc"
    }
  });

  return requests;
}

export async function getOutgoingFriendRequestsService(
  userId: string
) {
  const requests = await prisma.friendship.findMany({
    where: {
      requestorId: userId,
      status: "WAITING",
    },
    include: {
      receiver: {
        select: {
          id: true,
          username: true,
          avatarUrl: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  return requests;
}

export async function cancelFriendRequestService(
  senderId: string,
  friendshipId: string
) {
  const friendship = await prisma.friendship.findUnique({
    where: {
      id: friendshipId,
    },
  });

  if (!friendship) {
    throw new FriendRequestNotFoundError();
  }

  if (friendship.requestorId !== senderId) {
    throw new NotRequestSenderError();
  }

  if (friendship.status !== "WAITING") {
    throw new FriendRequestNotPendingError();
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const cancelledFriendship = await tx.friendship.delete({
        where: {
          id: friendshipId,
          requestorId: senderId,
          status: "WAITING",
        },
      });
      await resolveFriendRequestNotificationService(
        cancelledFriendship.receiverId,
        senderId,
        cancelledFriendship.createdAt,
        tx,
      );
      const notification = await createNotificationService(
        {
          recipientId: cancelledFriendship.receiverId,
          actorId: senderId,
          eventType: "FRIEND_REQUEST_CANCELED",
          title: "Friend request canceled",
          body: "A friend request sent to you was canceled.",
          targetPath: "/app/people",
        },
        tx,
      );
      return { ...cancelledFriendship, notification };
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw new FriendRequestNotPendingError();
    }

    throw error;
  }
}
