import type { ConversationUser } from "./conversation";

export type Message = {
  id: string;
  content: string;
  conversationId: string;
  senderId: string;
  createdAt: string;
  updatedAt: string;
  sender: ConversationUser;
};

export type MessageHistoryResponse = {
  messages: Message[];
  nextCursor: string | null;
};

export type MessageHistoryQuery = {
  cursor?: string;
  limit?: number;
};

export type CreateMessageInput = {
  content: string;
};
