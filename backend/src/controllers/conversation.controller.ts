import type { NextFunction, Request, Response } from "express";
import type { Server } from "socket.io";
import { z } from "zod";
import {
  ConversationRecipientNotFoundError,
  createDirectConversationService,
  createTeamConversationService,
  DirectConversationSelfError,
  listConversationsService,
} from "../services/conversation.service";
import {
  TeamAccessDeniedError,
  TeamNotFoundError,
} from "../services/team.service";
import {
  createDirectConversationValidator,
  createTeamConversationValidator,
} from "../validators/conversation.validator";
import { conversationRoom } from "../sockets/conversation.socket";
import { userRoom } from "../sockets/presence.socket";
import { teamRoom } from "../sockets/team.socket";

export async function listConversations(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const userId = req.auth?.userId;

  if (!userId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  try {
    const conversations = await listConversationsService(userId);

    res.status(200).json({ conversations });
  } catch (error) {
    next(error);
  }
}

export async function createDirectConversation(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const userId = req.auth?.userId;

  if (!userId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const result = createDirectConversationValidator.safeParse(
    req.body,
  );

  if (!result.success) {
    res.status(400).json({
      message: "Invalid direct conversation data",
      errors: z.flattenError(result.error),
    });
    return;
  }

  try {
    const { conversation, created } =
      await createDirectConversationService(
        userId,
        result.data,
      );

    const io = req.app.get("io") as Server | undefined;

    if (io && created) {
      const participantRooms = [
        userRoom(userId),
        userRoom(result.data.recipientId),
      ];

      io.in(participantRooms).socketsJoin(
        conversationRoom(conversation.id),
      );
      io.to(participantRooms).emit(
        "conversation:created",
        conversation,
      );
    }

    res
      .status(created ? 201 : 200)
      .json(conversation);
  } catch (error) {
    if (error instanceof DirectConversationSelfError) {
      res.status(400).json({
        message: error.message,
      });
      return;
    }

    if (
      error instanceof ConversationRecipientNotFoundError
    ) {
      res.status(404).json({
        message: error.message,
      });
      return;
    }

    next(error);
  }
}

export async function createTeamConversation(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const userId = req.auth?.userId;

  if (!userId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const result = createTeamConversationValidator.safeParse(
    req.body,
  );

  if (!result.success) {
    res.status(400).json({
      message: "Invalid team conversation data",
      errors: z.flattenError(result.error),
    });
    return;
  }

  try {
    const { conversation, created } =
      await createTeamConversationService(
        userId,
        result.data,
      );

    const io = req.app.get("io") as Server | undefined;

    if (io && created) {
      const targetRoom = teamRoom(result.data.teamId);

      io.in(targetRoom).socketsJoin(
        conversationRoom(conversation.id),
      );

      io.to(targetRoom).emit(
        "conversation:created",
        conversation,
      );
    }

    res
      .status(created ? 201 : 200)
      .json(conversation);
  } catch (error) {
    if (error instanceof TeamNotFoundError) {
      res.status(404).json({
        message: error.message,
      });
      return;
    }

    if (error instanceof TeamAccessDeniedError) {
      res.status(403).json({
        message: error.message,
      });
      return;
    }

    next(error);
  }
}
