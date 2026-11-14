import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import type { Server } from "socket.io";
import { RequestStatus } from "../src/generated/prisma/enums";
import {
  refreshPresenceSnapshots,
  userRoom,
  type PresenceSnapshotPayload,
} from "../src/sockets/presence.socket";
import { PresenceStore } from "../src/sockets/presence.store";
import { prisma } from "../src/utils/prisma";

type RecordedEvent = {
  room: string;
  event: string;
  payload: PresenceSnapshotPayload;
};

class RecordingSocket {
  readonly events: RecordedEvent[] = [];
}

class FakeIo {
  readonly events: RecordedEvent[] = [];
  private readonly socketsByRoom = new Map<string, Set<RecordingSocket>>();

  join(room: string, socket: RecordingSocket) {
    const sockets = this.socketsByRoom.get(room) ?? new Set<RecordingSocket>();
    sockets.add(socket);
    this.socketsByRoom.set(room, sockets);
  }

  to(room: string) {
    return {
      emit: (event: string, payload: PresenceSnapshotPayload) => {
        const recorded = { room, event, payload };
        this.events.push(recorded);
        for (const socket of this.socketsByRoom.get(room) ?? []) {
          socket.events.push(recorded);
        }
        return true;
      },
    };
  }
}

test("friendship changes refresh both users' sockets without notifying outsiders", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const createdUserIds: string[] = [];

  try {
    const users = [];
    for (const label of ["alice", "bob", "outsider"]) {
      const user = await prisma.user.create({
        data: {
          username: `refresh_${label}_${suffix}`,
          email: `refresh_${label}_${suffix}@test.local`,
        },
        select: { id: true },
      });
      users.push(user);
      createdUserIds.push(user.id);
    }

    const [alice, bob, outsider] = users;
    const friendship = await prisma.friendship.create({
      data: {
        requestorId: alice.id,
        receiverId: bob.id,
        status: RequestStatus.WAITING,
      },
    });

    const io = new FakeIo();
    const presenceStore = new PresenceStore();
    const aliceFirstTab = new RecordingSocket();
    const aliceSecondTab = new RecordingSocket();
    const bobTab = new RecordingSocket();
    const outsiderTab = new RecordingSocket();

    io.join(userRoom(alice.id), aliceFirstTab);
    io.join(userRoom(alice.id), aliceSecondTab);
    io.join(userRoom(bob.id), bobTab);
    io.join(userRoom(outsider.id), outsiderTab);

    presenceStore.connect(alice.id, "alice-socket-1");
    presenceStore.connect(alice.id, "alice-socket-2");
    presenceStore.connect(bob.id, "bob-socket");
    presenceStore.connect(outsider.id, "outsider-socket");

    await prisma.friendship.update({
      where: { id: friendship.id },
      data: { status: RequestStatus.ACCEPTED },
    });
    await refreshPresenceSnapshots(
      io as unknown as Server,
      presenceStore,
      [alice.id, bob.id, alice.id],
    );

    const aliceAccepted = {
      room: userRoom(alice.id),
      event: "presence:snapshot",
      payload: { onlineUserIds: [bob.id] },
    };
    const bobAccepted = {
      room: userRoom(bob.id),
      event: "presence:snapshot",
      payload: { onlineUserIds: [alice.id] },
    };

    assert.deepEqual(io.events, [aliceAccepted, bobAccepted]);
    assert.deepEqual(aliceFirstTab.events, [aliceAccepted]);
    assert.deepEqual(aliceSecondTab.events, [aliceAccepted]);
    assert.deepEqual(bobTab.events, [bobAccepted]);
    assert.deepEqual(outsiderTab.events, []);

    await prisma.friendship.delete({ where: { id: friendship.id } });
    await refreshPresenceSnapshots(
      io as unknown as Server,
      presenceStore,
      [alice.id, bob.id],
    );

    const aliceRemoved = {
      room: userRoom(alice.id),
      event: "presence:snapshot",
      payload: { onlineUserIds: [] },
    };
    const bobRemoved = {
      room: userRoom(bob.id),
      event: "presence:snapshot",
      payload: { onlineUserIds: [] },
    };

    assert.deepEqual(io.events, [
      aliceAccepted,
      bobAccepted,
      aliceRemoved,
      bobRemoved,
    ]);
    assert.deepEqual(aliceFirstTab.events, [aliceAccepted, aliceRemoved]);
    assert.deepEqual(aliceSecondTab.events, [aliceAccepted, aliceRemoved]);
    assert.deepEqual(bobTab.events, [bobAccepted, bobRemoved]);
    assert.deepEqual(outsiderTab.events, []);
  } finally {
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
  }
});
