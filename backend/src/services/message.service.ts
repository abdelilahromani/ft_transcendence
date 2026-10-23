import { ConversationType } from "../generated/prisma/enums";
import { prisma } from "../utils/prisma";
import type { CreateMessageInput } from "../validators/message.validator";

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

async function requireConversationAccess(
  conversationId: string,
  userId: string,
) {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: {
      id: true,
      type: true,
      members: {
        where: { userId },
        select: { userId: true },
        take: 1,
      },
      team: {
        select: {
          members: {
            where: { userId },
            select: { userId: true },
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
      : (conversation.team?.members.length ?? 0) > 0;

  if (!hasAccess) {
    throw new ConversationAccessDeniedError();
  }
}

const messageSelection = {
  id: true,
  content: true,
  conversationId: true,
  senderId: true,
  createdAt: true,
  updatedAt: true,
  sender: {
    select: {
      id: true,
      username: true,
      avatarUrl: true,
    },
  },
} as const;

export async function listMessagesService(
  conversationId: string,
  userId: string,
) {
  await requireConversationAccess(conversationId, userId);

  return prisma.message.findMany({
    where: { conversationId },
    orderBy: { createdAt: "asc" },
    select: messageSelection,
  });
}

export async function createMessageService(
  conversationId: string,
  userId: string,
  data: CreateMessageInput,
) {
  await requireConversationAccess(conversationId, userId);

  const [message] = await prisma.$transaction([
    prisma.message.create({
      data: {
        content: data.content,
        conversationId,
        senderId: userId,
      },
      select: messageSelection,
    }),
    prisma.conversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
      select: { id: true },
    }),
  ]);

  return message;
}
