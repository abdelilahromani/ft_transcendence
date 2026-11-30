import type { Message } from "./message";

export type ConversationType = "DIRECT" | "TEAM";

export type ConversationUser = {
  id: string;
  username: string;
  avatarUrl: string | null;
};

export type ConversationMember = {
  userId: string;
  user: ConversationUser;
  joinedAt?: string;
  lastReadAt?: string | null;
};

export type ConversationTeam = {
  id: string;
  name: string;
};

export type Conversation = {
  id: string;
  type: ConversationType;
  name: string | null;
  teamId: string | null;
  createdAt: string;
  updatedAt: string;
  directKey: string | null;
  members?: ConversationMember[];
  team?: ConversationTeam | null;
  lastMessage?: Message | null;
  unreadCount?: number;
};

export type ConversationListResponse = {
  conversations: Conversation[];
};

export type CreateDirectConversationInput = {
  recipientId: string;
};

export type CreateTeamConversationInput = {
  teamId: string;
};
