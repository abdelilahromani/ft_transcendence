import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import { parseCookie } from "cookie";
import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import { io as createSocketClient, type Socket } from "socket.io-client";
import app from "../src/app";
import { userRoom } from "../src/sockets/presence.socket";
import { prisma } from "../src/utils/prisma";

const jwtSecret = "account-deleted-socket-test-secret";
process.env.JWT_SECRET = jwtSecret;

async function verifyDeletion(mode: "self" | "admin") {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const userIds: string[] = [];
  const clients: Socket[] = [];
  const previousIo = app.get("io");
  const httpServer = createServer(app);
  const io = new Server(httpServer);

  app.set("io", io);
  io.use((socket, next) => {
    try {
      const token = parseCookie(socket.handshake.headers.cookie ?? "").token;
      if (!token) {
        next(new Error("Authentication required"));
        return;
      }
      const payload = jwt.verify(token, jwtSecret);
      if (typeof payload === "string" || typeof payload.userId !== "string") {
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
    void socket.join(userRoom(socket.data.userId));
  });

  await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  const address = httpServer.address();
  assert(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  async function createUser(label: string, role: "USER" | "ADMIN" | "SUPER_ADMIN" = "USER") {
    const user = await prisma.user.create({
      data: {
        username: `${label}_${suffix}`,
        globalRole: role,
        email: `${label}_${suffix}@test.local`,
      },
      select: { id: true },
    });
    userIds.push(user.id);
    return user.id;
  }

  async function connect(userId: string) {
    const client = createSocketClient(baseUrl, {
      autoConnect: false,
      transports: ["websocket"],
      extraHeaders: { cookie: `token=${jwt.sign({ userId }, jwtSecret)}` },
    });
    clients.push(client);
    const connected = new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Socket connection timed out")), 5_000);
      client.once("connect", () => {
        clearTimeout(timeout);
        resolve();
      });
      client.once("connect_error", (error) => {
        clearTimeout(timeout);
        reject(error);
      });
    });
    client.connect();
    await connected;
    return client;
  }

  let teamId: string | undefined;
  try {
    const deletedUserId = await createUser("deleted_user");
    const friend = await createUser("friend");
    const pending = await createUser("pending_friend");
    const dmPeer = await createUser("dm_peer");
    const teamOwner = await createUser("team_owner", "ADMIN");
    const teammate = await createUser("teammate");
    const admin = await createUser("system_admin", "SUPER_ADMIN");
    const outsider = await createUser("unrelated");

    const team = await prisma.team.create({
      data: {
        name: `Refresh ${suffix}`, adminId: teamOwner,
        members: { create: [deletedUserId, teammate, friend].map(userId => ({ userId })) },
      },
    });
    teamId = team.id;
    await prisma.friendship.createMany({
      data: [
        { requestorId: friend, receiverId: deletedUserId, status: "ACCEPTED" },
        { requestorId: deletedUserId, receiverId: pending, status: "WAITING" },
      ],
    });
    await prisma.conversation.create({
      data: {
        type: "DIRECT", directKey: [dmPeer, deletedUserId].sort().join(":"),
        members: { create: [{ userId: deletedUserId }, { userId: dmPeer }] },
      },
    });

    const deletedSocket = await connect(deletedUserId);
    const recipients = [friend, pending, dmPeer, teamOwner, teammate, admin, outsider];
    const observations = await Promise.all(recipients.map(async (id) => {
      const socket = await connect(id);
      const packets: unknown[][] = [];
      socket.on("account:deleted", (...args) => packets.push(args));
      // This acknowledgement comes after any deletion packets on the same socket.
      socket.on("test:flush", (ack: () => void) => ack());
      return { id, packets };
    }));

    const disconnected = new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Deleted account stayed connected")), 5000);
      deletedSocket.once("disconnect", () => {
        clearTimeout(timeout);
        resolve();
      });
    });
    const self = mode === "self";
    const response = await fetch(baseUrl + (self ? "/api/users/me" : `/api/admin/users/${deletedUserId}`), {
      method: "DELETE",
      headers: {
        cookie: `token=${jwt.sign({ userId: self ? deletedUserId : admin }, jwtSecret)}`,
        "content-type": "application/json",
      },
      body: self ? JSON.stringify({ confirmation: "DELETE" }) : undefined,
    });

    assert.equal(response.status, 204);
    await io.timeout(5000).emitWithAck("test:flush");
    await disconnected;
    assert.equal(deletedSocket.connected, false);
    for (const { id, packets } of observations) {
      assert.deepEqual(packets, id === outsider ? [] : [[]]);
    }
    assert.equal(await prisma.user.findUnique({ where: { id: deletedUserId } }), null);
  } finally {
    for (const client of clients) client.close();
    await new Promise<void>((resolve) => io.close(() => resolve()));
    app.set("io", previousIo);
    if (teamId) await prisma.team.deleteMany({ where: { id: teamId } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
    if (httpServer.listening) {
      await new Promise<void>((resolve, reject) => {
        httpServer.close((error) => error ? reject(error) : resolve());
      });
    }
  }
}

for (const mode of ["self", "admin"] as const) {
  test(`${mode} deletion refreshes only affected accounts without sharing an ID`, () => verifyDeletion(mode));
}
