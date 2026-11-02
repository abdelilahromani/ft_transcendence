import assert from "node:assert/strict";
import test from "node:test";
import type { Server, Socket } from "socket.io";
import {
  registerPresenceSocket,
  userRoom,
} from "../src/sockets/presence.socket";
import { PresenceStore } from "../src/sockets/presence.store";

type RecordedEvent = {
  rooms: string[];
  event: string;
  payload: unknown;
};

class FakeIo {
  readonly events: RecordedEvent[] = [];

  to(rooms: string | string[]) {
    const targetRooms = Array.isArray(rooms) ? rooms : [rooms];

    return {
      emit: (event: string, payload: unknown) => {
        this.events.push({ rooms: targetRooms, event, payload });
        return true;
      },
    };
  }
}

class FakeSocket {
  readonly id: string;
  readonly data: { userId?: string };
  readonly rooms = new Set<string>();
  readonly events: Array<{ event: string; payload: unknown }> = [];
  private disconnectListener?: () => void | Promise<void>;

  constructor(id: string, userId?: string) {
    this.id = id;
    this.data = { userId };
  }

  async join(room: string) {
    this.rooms.add(room);
  }

  on(event: string, listener: () => void) {
    if (event === "disconnect") {
      this.disconnectListener = listener;
    }

    return this;
  }

  emit(event: string, payload: unknown) {
    this.events.push({ event, payload });
    return true;
  }

  async disconnectFromServer() {
    await this.disconnectListener?.();
  }
}

test("presence socket joins its user room and tracks disconnection", async () => {
  const io = new FakeIo();
  const presenceStore = new PresenceStore();
  const socket = new FakeSocket("socket-1", "user-1");

  await registerPresenceSocket(
    io as unknown as Server,
    socket as unknown as Socket,
    presenceStore,
    async () => [],
  );

  assert.equal(socket.rooms.has(userRoom("user-1")), true);
  assert.equal(presenceStore.isOnline("user-1"), true);
  assert.deepEqual(socket.events, [
    {
      event: "presence:snapshot",
      payload: { onlineUserIds: [] },
    },
  ]);

  await socket.disconnectFromServer();

  assert.equal(presenceStore.isOnline("user-1"), false);
});

test("presence socket ignores a connection without a user ID", async () => {
  const io = new FakeIo();
  const presenceStore = new PresenceStore();
  const socket = new FakeSocket("socket-1");

  await registerPresenceSocket(
    io as unknown as Server,
    socket as unknown as Socket,
    presenceStore,
    async () => ["friend-1"],
  );

  assert.equal(socket.rooms.size, 0);
  assert.equal(socket.events.length, 0);
  assert.equal(io.events.length, 0);
  assert.deepEqual(presenceStore.getOnlineUserIds(["user-1"]), []);
});

test("presence events reflect first connection and final disconnection", async () => {
  const io = new FakeIo();
  const presenceStore = new PresenceStore();
  const firstSocket = new FakeSocket("socket-1", "user-1");
  const secondSocket = new FakeSocket("socket-2", "user-1");
  const loadFriendIds = async () => ["friend-1", "friend-2"];

  presenceStore.connect("friend-1", "friend-socket");

  await registerPresenceSocket(
    io as unknown as Server,
    firstSocket as unknown as Socket,
    presenceStore,
    loadFriendIds,
  );

  await registerPresenceSocket(
    io as unknown as Server,
    secondSocket as unknown as Socket,
    presenceStore,
    loadFriendIds,
  );

  assert.deepEqual(firstSocket.events[0], {
    event: "presence:snapshot",
    payload: { onlineUserIds: ["friend-1"] },
  });
  assert.deepEqual(secondSocket.events[0], {
    event: "presence:snapshot",
    payload: { onlineUserIds: ["friend-1"] },
  });
  assert.deepEqual(io.events, [
    {
      rooms: [userRoom("friend-1"), userRoom("friend-2")],
      event: "presence:changed",
      payload: { userId: "user-1", status: "online" },
    },
  ]);

  await firstSocket.disconnectFromServer();
  assert.equal(io.events.length, 1);

  await secondSocket.disconnectFromServer();
  assert.deepEqual(io.events[1], {
    rooms: [userRoom("friend-1"), userRoom("friend-2")],
    event: "presence:changed",
    payload: { userId: "user-1", status: "offline" },
  });
});

test("presence socket cleans up when it disconnects while friends load", async () => {
  const io = new FakeIo();
  const presenceStore = new PresenceStore();
  const socket = new FakeSocket("socket-1", "user-1");
  let finishLoading: ((friendIds: string[]) => void) | undefined;
  const loadingFriends = new Promise<string[]>((resolve) => {
    finishLoading = resolve;
  });

  const registration = registerPresenceSocket(
    io as unknown as Server,
    socket as unknown as Socket,
    presenceStore,
    async () => loadingFriends,
  );

  await Promise.resolve();
  const disconnection = socket.disconnectFromServer();
  finishLoading?.([]);
  await Promise.all([registration, disconnection]);

  assert.equal(presenceStore.isOnline("user-1"), false);
});
