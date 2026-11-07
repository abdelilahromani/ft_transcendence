import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import {
  createMessageService,
  InvalidMessageCursorError,
  listMessagesService,
} from "../services/message.service";
import {
  ConversationAccessDeniedError,
  ConversationNotFoundError,
} from "../services/conversation-access.service";
import {
  conversationIdValidator,
  createMessageValidator,
  messageHistoryQueryValidator,
} from "../validators/message.validator";
import type { Server } from "socket.io";
import { conversationRoom } from "../sockets/conversation.socket";

function handleMessageServiceError(error: unknown, res: Response) {
  if (error instanceof ConversationNotFoundError) {
    res.status(404).json({ message: error.message });
    return true;
  }

  if (error instanceof ConversationAccessDeniedError) {
    res.status(403).json({ message: error.message });
    return true;
  }

  return false;
}

export async function listMessages(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const userId = req.auth?.userId;

  if (!userId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const conversationIdResult = conversationIdValidator.safeParse(
    req.params.conversationId,
  );

  if (!conversationIdResult.success) {
    res.status(400).json({ message: "Invalid conversation ID" });
    return;
  }

  const queryResult = messageHistoryQueryValidator.safeParse(req.query);

  if (!queryResult.success) {
    res.status(400).json({
      message: "Invalid message history query",
      errors: z.flattenError(queryResult.error),
    });
    return;
  }

  try {
    const history = await listMessagesService(
      conversationIdResult.data,
      userId,
      queryResult.data,
    );

    res.status(200).json(history);
  } catch (error) {
    if (error instanceof InvalidMessageCursorError) {
      res.status(400).json({ message: error.message });
      return;
    }

    if (!handleMessageServiceError(error, res)) {
      next(error);
    }
  }
}

export async function createMessage(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const userId = req.auth?.userId;

  if (!userId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const conversationIdResult = conversationIdValidator.safeParse(
    req.params.conversationId,
  );

  if (!conversationIdResult.success) {
    res.status(400).json({ message: "Invalid conversation ID" });
    return;
  }

  const dataResult = createMessageValidator.safeParse(req.body);

  if (!dataResult.success) {
    res.status(400).json({
      message: "Invalid message data",
      errors: z.flattenError(dataResult.error),
    });
    return;
  }

  try {
    const message = await createMessageService(
      conversationIdResult.data,
      userId,
      dataResult.data,
    );

    const io = req.app.get("io") as Server | undefined;
    if (io) {
      io.to(conversationRoom(conversationIdResult.data)).emit(
        "message:created",
        message,
      );
    }

    res.status(201).json(message);
  } catch (error) {
    if (!handleMessageServiceError(error, res)) {
      next(error);
    }
  }
}
