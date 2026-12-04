import type { Server } from "socket.io";

export function emitAccountDeleted(io: Server, userId: string) {
  io.emit("account:deleted", { userId });
}