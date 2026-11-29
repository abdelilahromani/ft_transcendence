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
import {
  ConversationType,
  TeamRole,
} from "../src/generated/prisma/enums";
import { conversationRoom } from "../src/sockets/conversation.socket";
import { restoreSocketMembershipRooms } from "../src/sockets/membership.socket";
import {
  registerPresenceSocket,
  userRoom,
} from "../src/sockets/presence.socket";
import { PresenceStore } from "../src/sockets/presence.store";
import { teamRoom } from "../src/sockets/team.socket";
import { prisma } from "../src/utils/prisma";

type TeamDeletedEvent = {
  teamId: string;
};

const jwtSecret = process.env.JWT_SECRET ?? "test-jwt-secret";

function attachTestSocketServer(
  httpServer: ReturnType<typeof createServer>,
) {
  const io = new Server(httpServer);
  const presenceStore = new PresenceStore();

  app.set("io", io);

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
    void registerPresenceSocket(
      io,
      socket,
      presenceStore,
      async () => [],
    );
    void restoreSocketMembershipRooms(socket).catch((error) => {
      console.error("Failed to restore test socket rooms", error);
    });
  });

  return io;
}

function connectSocket(baseUrl: string, userId: string) {
  const socket = createSocketClient(baseUrl, {
    transports: ["websocket"],
    forceNew: true,
    reconnection: false,
    extraHeaders: {
      cookie: `token=${jwt.sign({ userId }, jwtSecret)}`,
    },
  });

  return new Promise<Socket>((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.close();
      reject(new Error("Timed out while connecting the socket client"));
    }, 2_000);

    socket.once("connect", () => {
      clearTimeout(timeout);
      resolve(socket);
    });
    socket.once("connect_error", (error) => {
      clearTimeout(timeout);
      socket.close();
      reject(error);
    });
  });
}

function socketHasRoom(io: Server, socket: Socket, room: string) {
  assert(socket.id, "Connected socket must have an ID");
  return io.sockets.sockets.get(socket.id)?.rooms.has(room) ?? false;
}

async function waitForRoom(
  io: Server,
  socket: Socket,
  room: string,
) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (socketHasRoom(io, socket, room)) {
      return;
    }

    await delay(10);
  }

  assert.fail(`Socket did not join room ${room}`);
}

function waitForTeamDeleted(socket: Socket) {
  return new Promise<TeamDeletedEvent>((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error("Timed out waiting for team:deleted")),
      2_000,
    );

    socket.once("team:deleted", (event: TeamDeletedEvent) => {
      clearTimeout(timeout);
      resolve(event);
    });
  });
}

function deleteTeamRequest(
  baseUrl: string,
  teamId: string,
  userId: string,
) {
  return fetch(`${baseUrl}/api/teams/${teamId}`, {
    method: "DELETE",
    headers: {
      cookie: `token=${jwt.sign({ userId }, jwtSecret)}`,
    },
  });
}

test("team deletion notifies members and removes their socket rooms", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const userIds: string[] = [];
  const sockets: Socket[] = [];
  let teamId: string | undefined;
  let conversationId: string | undefined;

  const httpServer = createServer(app);
  const io = attachTestSocketServer(httpServer);

  await new Promise<void>((resolve) =>
    httpServer.listen(0, "127.0.0.1", resolve),
  );

  const address = httpServer.address();
  assert(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const users = await Promise.all(
      ["delete_admin", "delete_member", "delete_outsider"].map(
        (label) =>
          prisma.user.create({
            data: {
              username: `${label}_${suffix}`,
              email: `${label}_${suffix}@test.local`,
              ...(label === "delete_admin" ? { globalRole: "ADMIN" } : {}),
            },
            select: { id: true },
          }),
      ),
    );
    const [admin, member, outsider] = users;
    userIds.push(...users.map((user) => user.id));

    const team = await prisma.team.create({
      data: {
        name: `Deleted socket team ${suffix}`,
        createdById: admin.id,
        adminId: admin.id,
        members: {
          create: [
            { userId: member.id, role: TeamRole.MEMBER },
          ],
        },
      },
      select: { id: true, name: true },
    });
    teamId = team.id;

    const conversation = await prisma.conversation.create({
      data: {
        type: ConversationType.TEAM,
        teamId: team.id,
        name: team.name,
      },
      select: { id: true },
    });
    conversationId = conversation.id;

    const adminSocket = await connectSocket(baseUrl, admin.id);
    const memberSocket = await connectSocket(baseUrl, member.id);
    const outsiderSocket = await connectSocket(baseUrl, outsider.id);
    sockets.push(adminSocket, memberSocket, outsiderSocket);

    const expectedTeamRoom = teamRoom(team.id);
    const expectedConversationRoom = conversationRoom(conversation.id);

    await Promise.all([
      waitForRoom(io, adminSocket, userRoom(admin.id)),
      waitForRoom(io, memberSocket, userRoom(member.id)),
      waitForRoom(io, outsiderSocket, userRoom(outsider.id)),
      waitForRoom(io, adminSocket, expectedTeamRoom),
      waitForRoom(io, memberSocket, expectedTeamRoom),
      waitForRoom(io, adminSocket, expectedConversationRoom),
      waitForRoom(io, memberSocket, expectedConversationRoom),
    ]);

    let adminEventCount = 0;
    let memberEventCount = 0;
    let outsiderEventCount = 0;
    adminSocket.on("team:deleted", () => adminEventCount += 1);
    memberSocket.on("team:deleted", () => memberEventCount += 1);
    outsiderSocket.on("team:deleted", () => outsiderEventCount += 1);

    const deniedResponse = await deleteTeamRequest(
      baseUrl,
      team.id,
      outsider.id,
    );

    assert.equal(deniedResponse.status, 403);
    await delay(100);
    assert.equal(adminEventCount, 0);
    assert.equal(memberEventCount, 0);
    assert.equal(outsiderEventCount, 0);
    assert.notEqual(
      await prisma.team.findUnique({ where: { id: team.id } }),
      null,
    );

    const adminDeleted = waitForTeamDeleted(adminSocket);
    const memberDeleted = waitForTeamDeleted(memberSocket);
    const deletedResponse = await deleteTeamRequest(
      baseUrl,
      team.id,
      admin.id,
    );

    assert.equal(deletedResponse.status, 204);
    const [adminEvent, memberEvent] = await Promise.all([
      adminDeleted,
      memberDeleted,
    ]);
    assert.deepEqual(adminEvent, { teamId: team.id });
    assert.deepEqual(memberEvent, { teamId: team.id });

    await delay(100);
    assert.equal(adminEventCount, 1);
    assert.equal(memberEventCount, 1);
    assert.equal(outsiderEventCount, 0);

    assert.equal(socketHasRoom(io, adminSocket, expectedTeamRoom), false);
    assert.equal(socketHasRoom(io, memberSocket, expectedTeamRoom), false);
    assert.equal(
      socketHasRoom(io, adminSocket, expectedConversationRoom),
      false,
    );
    assert.equal(
      socketHasRoom(io, memberSocket, expectedConversationRoom),
      false,
    );
    assert.equal(
      socketHasRoom(io, outsiderSocket, expectedTeamRoom),
      false,
    );

    assert.equal(
      await prisma.team.findUnique({ where: { id: team.id } }),
      null,
    );
    assert.equal(
      await prisma.conversation.findUnique({
        where: { id: conversation.id },
      }),
      null,
    );

    teamId = undefined;
    conversationId = undefined;
  } finally {
    for (const socket of sockets) {
      socket.close();
    }

    await new Promise<void>((resolve) => io.close(() => resolve()));
    app.set("io", null);

    if (teamId) {
      await prisma.team.deleteMany({ where: { id: teamId } });
    }

    if (conversationId) {
      await prisma.conversation.deleteMany({
        where: { id: conversationId },
      });
    }

    if (userIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: userIds } },
      });
    }

    await prisma.$disconnect();

    if (httpServer.listening) {
      await new Promise<void>((resolve, reject) => {
        httpServer.close((error) => (error ? reject(error) : resolve()));
      });
    }
  }
});
