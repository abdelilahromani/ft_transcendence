import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import { parseCookie } from "cookie";
import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import {
  io as createSocketClient,
  type Socket,
} from "socket.io-client";
import app from "../src/app";
import { RequestStatus } from "../src/generated/prisma/enums";
import {
  type PresenceChangedPayload,
  type PresenceSnapshotPayload,
  registerPresenceSocket,
} from "../src/sockets/presence.socket";
import { PresenceStore } from "../src/sockets/presence.store";
import { prisma } from "../src/utils/prisma";

const jwtSecret =
  process.env.JWT_SECRET ?? "presence-integration-test-secret";
process.env.JWT_SECRET = jwtSecret;

function attachPresenceServer(
  httpServer: ReturnType<typeof createServer>,
) {
  const io = new Server(httpServer);
  const presenceStore = new PresenceStore();

  io.use((socket, next) => {
    const cookieHeader = socket.handshake.headers.cookie;

    if (!cookieHeader) {
      next(new Error("Authentication required"));
      return;
    }

    const token = parseCookie(cookieHeader).token;

    if (!token) {
      next(new Error("Authentication required"));
      return;
    }

    try {
      const payload = jwt.verify(token, jwtSecret);

      if (
        typeof payload === "string" ||
        typeof payload.userId !== "string"
      ) {
        next(new Error("Authentication required"));
        return;
      }

      socket.data.userId = payload.userId;
      next();
    } catch {
      next(new Error("Authentication required"));
    }
  });

  io.on("connection", (socket) => {
    void registerPresenceSocket(io, socket, presenceStore).catch((error) => {
      console.error("Failed to register test presence", error);
    });
  });

  return io;
}

function createAuthenticatedSocket(baseUrl: string, userId: string) {
  return createSocketClient(baseUrl, {
    autoConnect: false,
    transports: ["websocket"],
    forceNew: true,
    reconnection: false,
    extraHeaders: {
      cookie: `token=${jwt.sign({ userId }, jwtSecret)}`,
    },
  });
}

function connectSocket(socket: Socket) {
  return new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      cleanup();
      socket.close();
      reject(new Error("Timed out while connecting the socket client"));
    }, 2_000);

    const cleanup = () => {
      clearTimeout(timeout);
      socket.off("connect", handleConnect);
      socket.off("connect_error", handleConnectError);
    };

    const handleConnect = () => {
      cleanup();
      resolve();
    };

    const handleConnectError = (error: Error) => {
      cleanup();
      socket.close();
      reject(error);
    };

    socket.once("connect", handleConnect);
    socket.once("connect_error", handleConnectError);
    socket.connect();
  });
}

function waitForSnapshot(socket: Socket) {
  return new Promise<PresenceSnapshotPayload>((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.off("presence:snapshot", handleSnapshot);
      reject(new Error("Timed out waiting for presence:snapshot"));
    }, 2_000);

    const handleSnapshot = (payload: PresenceSnapshotPayload) => {
      clearTimeout(timeout);
      resolve(payload);
    };

    socket.once("presence:snapshot", handleSnapshot);
  });
}

function waitForPresenceChange(
  socket: Socket,
  expected: PresenceChangedPayload,
) {
  return new Promise<PresenceChangedPayload>((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.off("presence:changed", handlePresenceChange);
      reject(
        new Error(
          `Timed out waiting for ${expected.userId} to become ${expected.status}`,
        ),
      );
    }, 2_000);

    const handlePresenceChange = (payload: PresenceChangedPayload) => {
      if (
        payload.userId !== expected.userId ||
        payload.status !== expected.status
      ) {
        return;
      }

      clearTimeout(timeout);
      socket.off("presence:changed", handlePresenceChange);
      resolve(payload);
    };

    socket.on("presence:changed", handlePresenceChange);
  });
}

test("presence reaches friends only and respects multiple active sockets", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const userIds: string[] = [];
  const sockets: Socket[] = [];
  const httpServer = createServer(app);
  const io = attachPresenceServer(httpServer);

  await new Promise<void>((resolve) =>
    httpServer.listen(0, "127.0.0.1", resolve),
  );

  const address = httpServer.address();
  assert(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const users = await Promise.all(
      ["presence_user", "presence_friend", "presence_outsider"].map(
        (label) =>
          prisma.user.create({
            data: {
              username: `${label}_${suffix}`,
              email: `${label}_${suffix}@test.local`,
            },
            select: { id: true },
          }),
      ),
    );
    const [user, friend, outsider] = users;
    userIds.push(...users.map((entry) => entry.id));

    await prisma.friendship.create({
      data: {
        requestorId: user.id,
        receiverId: friend.id,
        status: RequestStatus.ACCEPTED,
      },
    });

    const friendSocket = createAuthenticatedSocket(baseUrl, friend.id);
    sockets.push(friendSocket);
    const friendSnapshotPromise = waitForSnapshot(friendSocket);
    await connectSocket(friendSocket);
    assert.deepEqual(await friendSnapshotPromise, { onlineUserIds: [] });

    const outsiderSocket = createAuthenticatedSocket(baseUrl, outsider.id);
    sockets.push(outsiderSocket);
    const outsiderSnapshotPromise = waitForSnapshot(outsiderSocket);
    await connectSocket(outsiderSocket);
    assert.deepEqual(await outsiderSnapshotPromise, { onlineUserIds: [] });

    const friendEvents: PresenceChangedPayload[] = [];
    const outsiderEvents: PresenceChangedPayload[] = [];
    friendSocket.on("presence:changed", (payload: PresenceChangedPayload) => {
      friendEvents.push(payload);
    });
    outsiderSocket.on("presence:changed", (payload: PresenceChangedPayload) => {
      outsiderEvents.push(payload);
    });

    const firstUserSocket = createAuthenticatedSocket(baseUrl, user.id);
    sockets.push(firstUserSocket);
    const firstSnapshotPromise = waitForSnapshot(firstUserSocket);
    const onlineEventPromise = waitForPresenceChange(friendSocket, {
      userId: user.id,
      status: "online",
    });
    await connectSocket(firstUserSocket);

    assert.deepEqual(await firstSnapshotPromise, {
      onlineUserIds: [friend.id],
    });
    assert.deepEqual(await onlineEventPromise, {
      userId: user.id,
      status: "online",
    });

    const secondUserSocket = createAuthenticatedSocket(baseUrl, user.id);
    sockets.push(secondUserSocket);
    const secondSnapshotPromise = waitForSnapshot(secondUserSocket);
    await connectSocket(secondUserSocket);
    assert.deepEqual(await secondSnapshotPromise, {
      onlineUserIds: [friend.id],
    });

    await delay(100);
    assert.equal(
      friendEvents.filter(
        (event) => event.userId === user.id && event.status === "online",
      ).length,
      1,
    );

    firstUserSocket.close();
    await delay(150);
    assert.equal(
      friendEvents.some(
        (event) => event.userId === user.id && event.status === "offline",
      ),
      false,
    );

    const offlineEventPromise = waitForPresenceChange(friendSocket, {
      userId: user.id,
      status: "offline",
    });
    secondUserSocket.close();
    assert.deepEqual(await offlineEventPromise, {
      userId: user.id,
      status: "offline",
    });

    assert.equal(
      outsiderEvents.some((event) => event.userId === user.id),
      false,
    );
  } finally {
    for (const socket of sockets) {
      socket.close();
    }

    await new Promise<void>((resolve) => io.close(() => resolve()));
    if (httpServer.listening) {
      await new Promise<void>((resolve, reject) => {
        httpServer.close((error) => (error ? reject(error) : resolve()));
      });
    }

    await delay(50);
    await prisma.user.deleteMany({
      where: { id: { in: userIds } },
    });
    await prisma.$disconnect();
  }
});
