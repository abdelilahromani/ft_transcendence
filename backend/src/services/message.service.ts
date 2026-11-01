import { prisma } from "../utils/prisma";
import type { CreateMessageInput } from "../validators/message.validator";
import { requireConversationAccess } from "./conversation-access.service";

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
