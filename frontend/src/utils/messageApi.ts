import { apiRequest } from "./apiClient";
import type {
  CreateMessageInput,
  Message,
  MessageHistoryQuery,
  MessageHistoryResponse,
} from "../types/message";

// GET /api/conversations/:conversationId/messages
export function getMessageHistory(
  conversationId: string,
  query: MessageHistoryQuery = {},
) {
  const params = new URLSearchParams();

  if (query.cursor) {
    params.set("cursor", query.cursor);
  }

  if (query.limit !== undefined) {
    params.set("limit", String(query.limit));
  }

  const queryString = params.toString();

  const path =
    `/conversations/${conversationId}/messages` +
    (queryString ? `?${queryString}` : "");

  return apiRequest<MessageHistoryResponse>(path);
}

// POST /api/conversations/:conversationId/messages
export function sendMessage(
  conversationId: string,
  data: CreateMessageInput,
) {
  return apiRequest<Message>(
    `/conversations/${conversationId}/messages`,
    {
      method: "POST",
      body: JSON.stringify(data),
    },
  );
}
