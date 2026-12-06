import type { Server } from "socket.io";

import { userRoom } from "./presence.socket";

export function emitAccountDeleted(io: Server, recipientIds: string[]) {
  if (recipientIds.length === 0) return;
  io.to(recipientIds.map(userRoom)).emit("account:deleted");
}