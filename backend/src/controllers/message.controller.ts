import type { NextFunction, Request, Response } from "express";
import {
  ConversationAccessDeniedError,
  ConversationNotFoundError,
  createMessageService,
  listMessagesService,
} from "../services/message.service";
import {
  conversationIdValidator,
  createMessageValidator,
} from "../validators/message.validator";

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
  const conversationIdResult = conversationIdValidator.safeParse(
    req.params.conversationId,
  );

  if (!conversationIdResult.success) {
    res.status(400).json({ message: "Invalid conversation ID" });
    return;
  }

  try {
    const messages = await listMessagesService(
      conversationIdResult.data,
      res.locals.userId,
    );

    res.status(200).json({ messages });
  } catch (error) {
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
      errors: dataResult.error.flatten(),
    });
    return;
  }

  try {
    const message = await createMessageService(
      conversationIdResult.data,
      res.locals.userId,
      dataResult.data,
    );

    res.status(201).json(message);
  } catch (error) {
    if (!handleMessageServiceError(error, res)) {
      next(error);
    }
  }
}
