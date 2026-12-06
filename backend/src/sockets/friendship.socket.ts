import type { Server } from "socket.io";
import type { Friendship } from "../generated/prisma/client";
import { userRoom } from "./presence.socket";

export function emitFriendshipChanged(
  io: Server,
  friendship: Pick<Friendship, "id" | "requestorId" | "receiverId">,
) {
  io.to([
    userRoom(friendship.requestorId),
    userRoom(friendship.receiverId),
  ]).emit("friendship:changed", { friendshipId: friendship.id });
}
