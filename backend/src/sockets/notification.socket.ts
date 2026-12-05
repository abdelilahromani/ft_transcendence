import type { Server } from "socket.io";
import type { Notification } from "../generated/prisma/client";
import { userRoom } from "./presence.socket";

export function emitNotificationCreated(
  io: Server,
  notification: Notification,
) {
  io.to(userRoom(notification.recipientId)).emit(
    "notification:created",
    notification,
  );
}

export function emitNotificationRead(io: Server, userId: string) {
  io.to(userRoom(userId)).emit("notification:read");
}
