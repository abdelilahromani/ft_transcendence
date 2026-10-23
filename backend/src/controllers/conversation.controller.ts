import type { NextFunction, Request, Response } from "express";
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

export async function listConversations(
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const conversations = await listConversationsService(
      res.locals.userId,
    );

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
  const result = createDirectConversationValidator.safeParse(
    req.body,
  );

  if (!result.success) {
    res.status(400).json({
      message: "Invalid direct conversation data",
      errors: result.error.flatten(),
    });
    return;
  }

  try {
    const { conversation, created } =
      await createDirectConversationService(
        res.locals.userId,
        result.data,
      );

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
  const result = createTeamConversationValidator.safeParse(
    req.body,
  );

  if (!result.success) {
    res.status(400).json({
      message: "Invalid team conversation data",
      errors: result.error.flatten(),
    });
    return;
  }

  try {
    const { conversation, created } =
      await createTeamConversationService(
        res.locals.userId,
        result.data,
      );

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
