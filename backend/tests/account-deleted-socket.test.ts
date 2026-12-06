import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import { parseCookie } from "cookie";
import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import { io as createSocketClient, type Socket } from "socket.io-client";
import app from "../src/app";
import { GlobalRole } from "../src/generated/prisma/enums";
import { emitAccountDeleted } from "../src/sockets/account.socket";
import { registerTeamSocket } from "../src/sockets/team.socket";
import { userRoom } from "../src/sockets/presence.socket";
import { prisma } from "../src/utils/prisma";

const jwtSecret = "account-deleted-socket-test-secret";
process.env.JWT_SECRET = jwtSecret;

async function checkDeletionAudience(bySystemAdmin: boolean) {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const userIds: string[] = [];
  const clients: Socket[] = [];
  const teamIds: string[] = [];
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
    registerTeamSocket(socket);
  });

  await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  const address = httpServer.address();
  assert(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  async function createUser(label: string, globalRole: GlobalRole = GlobalRole.USER) {
    const user = await prisma.user.create({
      data: {
        username: `${label}_${suffix}`,
        email: `${label}_${suffix}@test.local`,
        globalRole,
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
    client.on("test:flush", (ack: () => void) => ack());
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

  try {
    const deletedUserId = await createUser("deleted_user");
    const observerId = await createUser("observer");
    const friend = await createUser("friend");
    const teammate = await createUser("teammate");
    const owner = await createUser("owner", GlobalRole.ADMIN);
    const peer = await createUser("dm_peer");
    const admin = await createUser("system_admin", GlobalRole.SUPER_ADMIN);
    const sender = await createUser("sender");
    const receiver = await createUser("receiver");
    const invitee = await createUser("invitee");
    const otherOwner = await createUser("other_owner", GlobalRole.ADMIN);
    const incoming = await prisma.friendship.create({
      data: { requestorId: sender, receiverId: deletedUserId },
    });
    const outgoing = await prisma.friendship.create({
      data: { requestorId: deletedUserId, receiverId: receiver },
    });
    await prisma.friendship.createMany({
      data: [
        { requestorId: friend, receiverId: deletedUserId, status: "ACCEPTED" },
        { requestorId: deletedUserId, receiverId: owner, status: "ACCEPTED" },
      ],
    });
    await prisma.conversation.create({
      data: {
        type: "DIRECT",
        directKey: [deletedUserId, peer].sort().join(":"),
        members: { create: [{ userId: deletedUserId }, { userId: peer }] },
      },
    });
    const team = await prisma.team.create({
      data: {
        name: `Deletion audience ${suffix}`,
        adminId: owner,
        createdById: owner,
        members: { create: [{ userId: deletedUserId, role: "MANAGER" }, { userId: teammate }] },
      },
    });
    teamIds.push(team.id);
    const otherTeam = await prisma.team.create({
      data: { name: `Other team ${suffix}`, adminId: otherOwner, createdById: otherOwner },
    });
    teamIds.push(otherTeam.id);
    await prisma.teamInvitation.createMany({
      data: [
        { teamId: team.id, inviterId: deletedUserId, inviteeId: invitee },
        { teamId: team.id, inviterId: deletedUserId, inviteeId: receiver },
        { teamId: otherTeam.id, inviterId: otherOwner, inviteeId: deletedUserId },
      ],
    });
    const deletedUserSockets = await Promise.all([connect(deletedUserId), connect(deletedUserId)]);
    const accountAudience = [friend, teammate, owner, peer, admin];
    const connectedUsers = [...accountAudience, friend, sender, receiver, invitee, otherOwner, observerId];
    const watchers = await Promise.all(connectedUsers.map(async id => {
      const socket = await connect(id);
      const events: unknown[] = [];
      const friendshipEvents: unknown[] = [];
      const invitationEvents: unknown[] = [];
      socket.on("account:deleted", payload => events.push(payload));
      socket.on("friendship:changed", payload => friendshipEvents.push(payload));
      socket.on("team:invitation-changed", payload => invitationEvents.push(payload));
      if (id === owner || id === teammate || id === otherOwner) {
        const teamId = id === otherOwner ? otherTeam.id : team.id;
        assert.deepEqual(await socket.timeout(5000).emitWithAck("team:join", { teamId }), { ok: true });
      }
      return { id, socket, events, friendshipEvents, invitationEvents };
    }));
    // An empty audience must not turn into a Socket.IO broadcast.
    emitAccountDeleted(io, deletedUserId, []);
    const disconnected = Promise.all(deletedUserSockets.map(socket =>
      new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Deleted user's socket stayed connected")), 5000);
        socket.once("disconnect", () => {
          clearTimeout(timer);
          resolve();
        });
      }),
    ));
    const path = bySystemAdmin ? `/api/admin/users/${deletedUserId.toUpperCase()}` : "/api/users/me";
    const token = jwt.sign({ userId: bySystemAdmin ? admin : deletedUserId }, jwtSecret);
    const response = await fetch(baseUrl + path, {
      method: "DELETE",
      headers: {
        cookie: `token=${token}`,
        "content-type": "application/json",
      },
      body: bySystemAdmin ? undefined : JSON.stringify({ confirmation: "DELETE" }),
    });

    assert.equal(response.status, 204);
    // Socket.IO preserves packet order. The acknowledgements cover earlier deletion events.
    await io.timeout(5000).emitWithAck("test:flush");
    await disconnected;
    for (const { id, socket, events, friendshipEvents, invitationEvents } of watchers) {
      assert.equal(socket.connected, true);
      assert.deepEqual(events, accountAudience.includes(id) ? [{ userId: deletedUserId }] : []);
      const request = id === sender ? incoming : id === receiver ? outgoing : undefined;
      assert.deepEqual(friendshipEvents, request ? [{ friendshipId: request.id }] : []);
      const expectedInvitations = [];
      if ([owner, teammate, receiver, invitee].includes(id)) expectedInvitations.push({ teamId: team.id });
      if (id === otherOwner) expectedInvitations.push({ teamId: otherTeam.id });
      assert.deepEqual(invitationEvents, expectedInvitations);
    }
    assert.equal(await prisma.friendship.count({ where: { id: { in: [incoming.id, outgoing.id] } } }), 0);
    assert.equal(await prisma.teamInvitation.count({ where: { teamId: { in: teamIds } } }), 0);
    assert.equal(await prisma.user.findUnique({ where: { id: deletedUserId } }), null);
  } finally {
    for (const client of clients) client.close();
    await new Promise<void>((resolve) => io.close(() => resolve()));
    app.set("io", previousIo);
    await prisma.team.deleteMany({ where: { id: { in: teamIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
    if (httpServer.listening) {
      await new Promise<void>((resolve, reject) => {
        httpServer.close((error) => error ? reject(error) : resolve());
      });
    }
  }
}

test("self-deletion reaches only affected accounts", { timeout: 15000 }, () => checkDeletionAudience(false));
test("System Admin deletion reaches only affected accounts", { timeout: 15000 }, () => checkDeletionAudience(true));
