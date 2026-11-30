import { apiRequest } from "./apiClient";
import type {
  Conversation,
  ConversationListResponse,
  CreateDirectConversationInput,
  CreateTeamConversationInput,
} from "../types/conversation";

// GET /api/conversations
export async function getConversations() {
  const result =
    await apiRequest<ConversationListResponse>("/conversations");

  return result.conversations;
}

export function markConversationRead(conversationId: string, messageId: string) {
  return apiRequest<void>(`/conversations/${conversationId}/read`, {
    method: "POST",
    body: JSON.stringify({ messageId }),
  });
}

// POST /api/conversations/direct
export function createDirectConversation(
  data: CreateDirectConversationInput,
) {
  return apiRequest<Conversation>("/conversations/direct", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

// POST /api/conversations/team
export function createTeamConversation(
  data: CreateTeamConversationInput,
) {
  return apiRequest<Conversation>("/conversations/team", {
    method: "POST",
    body: JSON.stringify(data),
  });
}
