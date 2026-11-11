import type { Server, Socket } from "socket.io";
import { getAcceptedFriendIds } from "../services/presence.service";
import type { PresenceStore } from "./presence.store";

export type PresenceStatus = "online" | "offline";

export type PresenceChangedPayload = {
  userId: string;
  status: PresenceStatus;
};

export type PresenceSnapshotPayload = {
  onlineUserIds: string[];
};

type FriendIdLoader = (userId: string) => Promise<string[]>;

export function userRoom(userId: string) {
  return `user:${userId}`;
}

export async function refreshPresenceSnapshots(
  io: Server,
  presenceStore: PresenceStore,
  userIds: string[],
): Promise<void> {
  for (const userId of new Set(userIds)) {
    const friendIds = await getAcceptedFriendIds(userId);

    io.to(userRoom(userId)).emit("presence:snapshot", {
      onlineUserIds: presenceStore.getOnlineUserIds(friendIds),
    } satisfies PresenceSnapshotPayload);
  }
}

export async function registerPresenceSocket(
  io: Server,
  socket: Socket,
  presenceStore: PresenceStore,
  loadFriendIds: FriendIdLoader = getAcceptedFriendIds,
): Promise<void> {
  const userId = socket.data.userId;

  if (typeof userId !== "string") {
    return;
  }

  await socket.join(userRoom(userId));
  const becameOnline = presenceStore.connect(userId, socket.id);

  socket.on("disconnect", async () => {
    const becameOffline = presenceStore.disconnect(userId, socket.id);

    if (!becameOffline) {
      return;
    }

    try {
      const friendIds = await loadFriendIds(userId);

      if (presenceStore.isOnline(userId)) {
        return;
      }

      emitPresenceChanged(io, friendIds, {
        userId,
        status: "offline",
      });
    } catch (error) {
      console.error("Failed to broadcast offline presence", error);
    }
  });

  try {
    const friendIds = await loadFriendIds(userId);

    socket.emit("presence:snapshot", {
      onlineUserIds: presenceStore.getOnlineUserIds(friendIds),
    } satisfies PresenceSnapshotPayload);

    if (becameOnline && presenceStore.isOnline(userId)) {
      emitPresenceChanged(io, friendIds, {
        userId,
        status: "online",
      });
    }
  } catch (error) {
    console.error("Failed to load presence snapshot", error);
  }
}

function emitPresenceChanged(
  io: Server,
  friendIds: string[],
  payload: PresenceChangedPayload,
) {
  if (friendIds.length === 0) {
    return;
  }

  io.to(friendIds.map(userRoom)).emit("presence:changed", payload);
}
