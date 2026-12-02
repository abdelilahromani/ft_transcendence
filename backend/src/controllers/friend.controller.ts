import {
  Request,
  Response, 
  NextFunction 
} from "express";

import { sendFriendRequestSchema } from "../validators/friend.validator";
import z from "zod";
import type { Server } from "socket.io";
import type { Notification } from "../generated/prisma/client";
import { userRoom } from "../sockets/presence.socket";
import { emitNotificationCreated } from "../sockets/notification.socket";
import {
  acceptFriendRequestService,
  AlreadyFriendsError, 
  CannotFriendYourselfError, 
  FriendNotFoundError, 
  FriendRequestAlreadyExistsError, 
  FriendRequestNotFoundError, 
  FriendRequestNotPendingError, 
  getFriendsService, 
  NotRequestReceiverError, 
  ReceiverNotFoundError, 
  rejectFriendRequestService, 
  removeFriendService, 
  sendFriendRequestService,
  getPendingFriendRequestsService,
  getOutgoingFriendRequestsService,
  cancelFriendRequestService,
  NotRequestSenderError,
} from "../services/friend.service";

function notifyFriendshipChanged(
  req: Request,
  friendship: { id: string; requestorId: string; receiverId: string },
  notification: Notification,
) {
  const io = req.app.get("io") as Server | undefined;
  io?.to([
    userRoom(friendship.requestorId),
    userRoom(friendship.receiverId),
  ]).emit("friendship:changed", { friendshipId: friendship.id });
  if (io) emitNotificationCreated(io, notification);
}

export async function sendFriendRequest(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const senderId = req.auth?.userId;
    if (!senderId) {
      return res.status(401).json({
        message: "Authentication required"
      });
    }
    const result = sendFriendRequestSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        message: "Invalid receiver ID",
        details: z.flattenError(result.error)
      });
    }
    const { notification, ...friendship } = await sendFriendRequestService(
      senderId,
      result.data.receiverId
    );

    notifyFriendshipChanged(req, friendship, notification);

    return res.status(201).json({
      message: "Friend request sent successfully",
      friendship
    });



  } catch (error) {
    if (error instanceof CannotFriendYourselfError) {
      return res.status(400).json({
        message: error.message
      });
    }

    if (error instanceof ReceiverNotFoundError) {
      return res.status(404).json({
        message: error.message
      });
    }

    if (error instanceof FriendRequestAlreadyExistsError) {
      return res.status(409).json({
        message: error.message
      });
    }

    if (error instanceof AlreadyFriendsError) {
      return res.status(409).json({
        message: error.message
      });
    }

    next(error);
  }
}

export async function acceptFriendRequest(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const receiverId = req.auth?.userId;

    if (!receiverId) {
      return res.status(401).json({
        message: "Authentication required"
      });
    }
    const result = z.uuid().safeParse(req.params.friendshipId);
    if (!result.success) {
      return res.status(400).json({
        message: "Invalid friendship ID"
      });
    }
    const { notification, ...friendship } = await acceptFriendRequestService(
      receiverId,
      result.data
    );
    notifyFriendshipChanged(req, friendship, notification);
    const refresh = req.app.get("refreshPresenceSnapshots") as
      | ((userIds: string[]) => Promise<void>)
      | undefined;
    
    if (typeof refresh === "function") {
      try {
        await refresh([
          friendship.requestorId,
          friendship.receiverId
        ]);
      } catch (error) {
        console.error("Failed to refresh presence", error);
      }
    }

    return res.status(200).json({
      message: "Friend request accepted",
      friendship
    });
    
  } catch (error) {
    if (error instanceof FriendRequestNotFoundError) {
      return res.status(404).json({
        message: error.message
      });
    }

    if (error instanceof NotRequestReceiverError) {
      return res.status(403).json({
        message: error.message
      });
    }

    if (error instanceof FriendRequestNotPendingError) {
      return res.status(409).json({
        message: error.message
      });
    }

    next(error);
  }
} 

export async function rejectFriendRequest(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const receiverId = req.auth?.userId;

    if (!receiverId) {
      return res.status(401).json({
        message: "Authentication required"
      });
    }

    const result = z.uuid().safeParse(req.params.friendshipId);

    if (!result.success) {
      return res.status(400).json({
        message: "Invalid friendship ID"
      });
    }

    const { notification, ...deletedFriendship } = await rejectFriendRequestService(
      receiverId,
      result.data
    );
    notifyFriendshipChanged(req, deletedFriendship, notification);
    return res.status(200).json({
      message: "Friend request rejected",
      friendship: deletedFriendship
    });

  } catch (error) {
    if (error instanceof FriendRequestNotFoundError) {
      return res.status(404).json({
        message: error.message
      });
    }

    if (error instanceof NotRequestReceiverError) {
      return res.status(403).json({
        message: error.message
      });
    }

    if (error instanceof FriendRequestNotPendingError) {
      return res.status(409).json({
        message: error.message
      });
    }

    next(error);
  }
}

export async function getFriends(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.auth?.userId;
    if (!userId) {
      return res.status(401).json({
        message: "Authentication required"
      });
    }
    const friends = await getFriendsService(userId);
    return res.status(200).json({
      friends
    });
  } catch (error) {
    next(error);
  }
}

export async function removeFriend(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.auth?.userId;

    if (!userId) {
      return res.status(401).json({
        message: "Authentication required"
      });
    }

    const friendId = req.params.userId;
    const result = z.uuid().safeParse(friendId);
    if (!result.success) {
      return res.status(400).json({
        message: "Invalid friend ID"
      });
    }
    const { notification, ...deletedFriendship } = await removeFriendService(
      userId,
      result.data
    );
    notifyFriendshipChanged(req, deletedFriendship, notification);
    const refresh = req.app.get("refreshPresenceSnapshots") as
      | ((userIds: string[]) => Promise<void>)
      | undefined;
    
    if (typeof refresh === "function") {
      try {
        await refresh([
          deletedFriendship.requestorId,
          deletedFriendship.receiverId
        ]);
      } catch (error) {
        console.error("Failed to refresh presence", error);
      }
    }
    return res.status(200).json({
      message: "Friend removed successfully",
      friendship: deletedFriendship
    });
  } catch (error) {
    if (error instanceof FriendNotFoundError) {
      return res.status(404).json({
        message: error.message
      });
    }
    next(error);
  }
}

export async function getPendingFriendRequests(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.auth?.userId;

    if (!userId) {
      return res.status(401).json({
        message: "Authentication required"
      });
    }

    const requests = await getPendingFriendRequestsService(userId);

    return res.status(200).json({
      requests
    });

  } catch (error) {
    next(error);
  }
}

export async function getOutgoingFriendRequests(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.auth?.userId;

    if (!userId) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    const requests = await getOutgoingFriendRequestsService(userId);

    return res.status(200).json({
      requests,
    });
  } catch (error) {
    next(error);
  }
}

export async function cancelFriendRequest(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const senderId = req.auth?.userId;

    if (!senderId) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    const result = z.uuid().safeParse(req.params.friendshipId);

    if (!result.success) {
      return res.status(400).json({
        message: "Invalid friendship ID",
      });
    }

    const { notification, ...cancelledFriendship } = await cancelFriendRequestService(
      senderId,
      result.data
    );
    notifyFriendshipChanged(req, cancelledFriendship, notification);

    return res.status(200).json({
      message: "Friend request cancelled successfully",
    });
  } catch (error) {
    if (error instanceof FriendRequestNotFoundError) {
      return res.status(404).json({
        message: error.message,
      });
    }

    if (error instanceof NotRequestSenderError) {
      return res.status(403).json({
        message: error.message,
      });
    }

    if (error instanceof FriendRequestNotPendingError) {
      return res.status(409).json({
        message: error.message,
      });
    }

    next(error);
  }
}
