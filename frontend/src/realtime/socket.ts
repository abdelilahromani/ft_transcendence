import { io, type Socket } from "socket.io-client";
import type { Conversation } from "../types/conversation";
import type { Message } from "../types/message";
import type { AppNotification } from "../types/notification";

type RoomAcknowledgement =
  | { ok: true }
  | { ok: false; message: string };

type TaskEvent = {
  id: string;
  teamId: string;
};

type TeamCacheEvent = {
  teamId: string;
};

type ServerToClientEvents = {
  "message:created": (message: Message) => void;
  "conversation:created": (conversation: Conversation) => void;
  "friendship:changed": (data: { friendshipId: string }) => void;
  "notification:created": (notification: AppNotification) => void;
  "notification:read": () => void;
  "account:deleted": (data: { userId: string }) => void;
  "admin-access-request:changed": () => void;

  "presence:snapshot": (data: {
    onlineUserIds: string[];
  }) => void;

  "presence:changed": (data: {
    userId: string;
    status: "online" | "offline";
  }) => void;
  "task:created": (task: TaskEvent) => void;
  "task:updated": (task: TaskEvent) => void;
  "task:deleted": (task: TaskEvent) => void;
  "team:deleted": (data: { teamId: string }) => void;
  "team:updated": (data: TeamCacheEvent) => void;
  "team:membership-changed": (data: TeamCacheEvent) => void;
  "team:invitation-changed": (data: TeamCacheEvent) => void;
};

type ClientToServerEvents = {
  "conversation:join": (
    data: { conversationId: string },
    acknowledge: (result: RoomAcknowledgement) => void,
  ) => void;

  "conversation:leave": (
    data: { conversationId: string },
    acknowledge: (result: RoomAcknowledgement) => void,
  ) => void;

  "team:join": (
    data: { teamId: string },
    acknowledge: (result: RoomAcknowledgement) => void,
  ) => void;

  "team:leave": (
    data: { teamId: string },
    acknowledge: (result: RoomAcknowledgement) => void,
  ) => void;
};

export const socket: Socket<
  ServerToClientEvents,
  ClientToServerEvents
> = io(undefined, {
  path: "/socket.io",
  autoConnect: false,
  withCredentials: true,
});
