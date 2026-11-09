import { prisma } from "../utils/prisma";
import type {
  CreateMessageInput,
  MessageHistoryQuery,
} from "../validators/message.validator";
import { requireConversationAccess } from "./conversation-access.service";

export class InvalidMessageCursorError extends Error {
  constructor() {
    super("Invalid message cursor");
    this.name = "InvalidMessageCursorError";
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
  query: MessageHistoryQuery,
) {
  await requireConversationAccess(conversationId, userId);

  if (query.cursor) {
    const cursorMessage = await prisma.message.findUnique({
      where: { id: query.cursor },
      select: { conversationId: true },
    });

    if (cursorMessage?.conversationId !== conversationId) {
      throw new InvalidMessageCursorError();
    }
  }

  const messages = await prisma.message.findMany({
    where: { conversationId },
    orderBy: [
      { createdAt: "desc" },
      { id: "desc" },
    ],
    take: query.limit + 1,
    ...(query.cursor
      ? {
          cursor: { id: query.cursor },
          skip: 1,
        }
      : {}),
    select: messageSelection,
  });

  const hasMore = messages.length > query.limit;
  const page = messages.slice(0, query.limit);
  const nextCursor = hasMore
    ? page.at(-1)?.id ?? null
    : null;

  return {
    messages: page.reverse(),
    nextCursor,
  };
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
