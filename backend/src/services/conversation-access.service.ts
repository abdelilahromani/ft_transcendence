import { ConversationType } from "../generated/prisma/enums";
import { prisma } from "../utils/prisma";

export class ConversationNotFoundError extends Error {
  constructor() {
    super("Conversation not found");
    this.name = "ConversationNotFoundError";
  }
}

export class ConversationAccessDeniedError extends Error {
  constructor() {
    super("You do not have access to this conversation");
    this.name = "ConversationAccessDeniedError";
  }
}

export async function requireConversationAccess(
  conversationId: string,
  userId: string,
) {
  const conversation = await prisma.conversation.findUnique({
    where: {
      id: conversationId,
    },
    select: {
      id: true,
      type: true,
      members: {
        where: {
          userId,
        },
        select: {
          userId: true,
        },
        take: 1,
      },
      team: {
        select: {
          adminId: true,
          members: {
            where: {
              userId,
            },
            select: {
              userId: true,
            },
            take: 1,
          },
        },
      },
    },
  });

  if (!conversation) {
    throw new ConversationNotFoundError();
  }

  const hasAccess =
    conversation.type === ConversationType.DIRECT
      ? conversation.members.length > 0
      : conversation.team?.adminId === userId ||
        (conversation.team?.members.length ?? 0) > 0;

  if (!hasAccess) {
    throw new ConversationAccessDeniedError();
  }
}
