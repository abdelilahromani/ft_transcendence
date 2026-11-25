import { io, type Socket } from "socket.io-client";
import type { Conversation } from "../types/conversation";
import type { Message } from "../types/message";

type RoomAcknowledgement =
  | { ok: true }
  | { ok: false; message: string };

type ServerToClientEvents = {
  "message:created": (message: Message) => void;
  "conversation:created": (conversation: Conversation) => void;

  "presence:snapshot": (data: {
    onlineUserIds: string[];
  }) => void;

  "presence:changed": (data: {
    userId: string;
    status: "online" | "offline";
  }) => void;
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
