import type { Socket } from "socket.io";
import { getSocketMembershipsService } from "../services/socket-membership.service";
import { conversationRoom } from "./conversation.socket";
import { teamRoom } from "./team.socket";

export async function restoreSocketMembershipRooms(
  socket: Socket,
): Promise<void> {
  const userId = socket.data.userId;

  if (typeof userId !== "string") {
    return;
  }

  const { teamIds, conversationIds } =
    await getSocketMembershipsService(userId);

  const teamRooms = teamIds.map(
    (teamId) => teamRoom(teamId),
  );

  const conversationRooms = conversationIds.map(
    (conversationId) => conversationRoom(conversationId),
  );

  const rooms = [
    ...teamRooms,
    ...conversationRooms,
  ];

  if (rooms.length === 0) {
    return;
  }

  await socket.join(rooms);
}