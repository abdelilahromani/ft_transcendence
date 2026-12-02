import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import { parseCookie } from "cookie";
import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import { io as createClient, type Socket } from "socket.io-client";
import app from "../src/app";
import { registerPresenceSocket } from "../src/sockets/presence.socket";
import { PresenceStore } from "../src/sockets/presence.store";
import { prisma } from "../src/utils/prisma";

const jwtSecret = process.env.JWT_SECRET ?? "test-jwt-secret";
process.env.JWT_SECRET = jwtSecret;

function waitForFriendshipEvent(socket: Socket) {
  return new Promise<{ friendshipId: string }>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Friendship event timed out")), 2000);
    socket.once("friendship:changed", (payload) => {
      clearTimeout(timeout);
      resolve(payload);
    });
  });
}

test("friendship changes notify both users without notifying outsiders", async () => {
  const suffix = randomUUID().slice(0, 8);
  const users = await Promise.all(
    ["sender", "receiver", "outsider"].map((label) =>
      prisma.user.create({
        data: {
          username: `friend_event_${label}_${suffix}`,
          email: `friend_event_${label}_${suffix}@test.local`,
        },
        select: { id: true },
      }),
    ),
  );
  const [sender, receiver, outsider] = users;
  const httpServer = createServer(app);
  const io = new Server(httpServer);
  const presenceStore = new PresenceStore();
  const sockets: Socket[] = [];
  app.set("io", io);

  io.use((socket, next) => {
    try {
      const token = parseCookie(socket.handshake.headers.cookie ?? "").token;
      if (!token) throw new Error("Missing socket token");
      const payload = jwt.verify(token, jwtSecret);
      if (typeof payload === "string" || typeof payload.userId !== "string") {
        throw new Error("Invalid socket user");
      }
      socket.data.userId = payload.userId;
      next();
    } catch {
      next(new Error("Authentication required"));
    }
  });

  io.on("connection", (socket) => {
    void registerPresenceSocket(io, socket, presenceStore, async () => []);
  });

  try {
    await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
    const address = httpServer.address();
    assert(address && typeof address !== "string");
    const baseUrl = `http://127.0.0.1:${address.port}`;

    async function connect(userId: string) {
      const socket = createClient(baseUrl, {
        transports: ["websocket"],
        forceNew: true,
        reconnection: false,
        autoConnect: false,
        extraHeaders: { cookie: `token=${jwt.sign({ userId }, jwtSecret)}` },
      });
      sockets.push(socket);
      const connected = new Promise<void>((resolve, reject) => {
        socket.once("presence:snapshot", () => resolve());
        socket.once("connect_error", reject);
      });
      socket.connect();
      await connected;
      return socket;
    }

    const [senderSocket, receiverSocket, outsiderSocket] = await Promise.all([
      connect(sender.id),
      connect(receiver.id),
      connect(outsider.id),
    ]);
    const outsiderEvents: unknown[] = [];
    outsiderSocket.on("friendship:changed", (event) => outsiderEvents.push(event));

    async function request(method: string, path: string, userId: string, body?: object) {
      const senderEvent = waitForFriendshipEvent(senderSocket);
      const receiverEvent = waitForFriendshipEvent(receiverSocket);
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          cookie: `token=${jwt.sign({ userId }, jwtSecret)}`,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      assert(response.ok, `${method} ${path} returned ${response.status}`);
      const [senderPayload, receiverPayload] = await Promise.all([
        senderEvent,
        receiverEvent,
      ]);
      assert.deepEqual(senderPayload, receiverPayload);
      return { response, friendshipId: senderPayload.friendshipId };
    }

    const first = await request("POST", "/api/friends/requests", sender.id, {
      receiverId: receiver.id,
    });
    assert.equal(first.response.status, 201);
    assert.equal((await first.response.json()).friendship.id, first.friendshipId);
    async function unreadRequestAlerts() {
      return prisma.notification.count({
        where: {
          recipientId: receiver.id,
          actorId: sender.id,
          eventType: "FRIEND_REQUEST_CREATED",
          readAt: null,
        },
      });
    }
    assert.equal(await unreadRequestAlerts(), 1);
    assert.equal((await request("DELETE", `/api/friends/requests/${first.friendshipId}/cancel`, sender.id)).friendshipId, first.friendshipId);
    assert.equal(await unreadRequestAlerts(), 0);

    const second = await request("POST", "/api/friends/requests", sender.id, {
      receiverId: receiver.id,
    });
    assert.equal(await unreadRequestAlerts(), 1);
    assert.equal((await request("DELETE", `/api/friends/requests/${second.friendshipId}`, receiver.id)).friendshipId, second.friendshipId);
    assert.equal(await unreadRequestAlerts(), 0);

    const third = await request("POST", "/api/friends/requests", sender.id, {
      receiverId: receiver.id,
    });
    assert.equal(await unreadRequestAlerts(), 1);
    assert.equal((await request("PATCH", `/api/friends/requests/${third.friendshipId}/accept`, receiver.id)).friendshipId, third.friendshipId);
    assert.equal(await unreadRequestAlerts(), 0);
    assert.equal((await request("DELETE", `/api/friends/${receiver.id}`, sender.id)).friendshipId, third.friendshipId);
    assert.deepEqual(outsiderEvents, []);
  } finally {
    for (const socket of sockets) socket.close();
    app.set("io", undefined);
    await new Promise<void>((resolve) => io.close(() => resolve()));
    await prisma.friendship.deleteMany({
      where: {
        OR: [
          { requestorId: { in: users.map((user) => user.id) } },
          { receiverId: { in: users.map((user) => user.id) } },
        ],
      },
    });
    await prisma.user.deleteMany({ where: { id: { in: users.map((user) => user.id) } } });
    await prisma.$disconnect();
  }
});
