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
  GlobalRole,
  TeamRole,
} from "../src/generated/prisma/enums";
import {
  conversationRoom,
} from "../src/sockets/conversation.socket";
import { restoreSocketMembershipRooms } from "../src/sockets/membership.socket";
import { teamRoom } from "../src/sockets/team.socket";
import { prisma } from "../src/utils/prisma";

const jwtSecret = process.env.JWT_SECRET ?? "test-jwt-secret";

function attachTestSocketServer(
  httpServer: ReturnType<typeof createServer>,
) {
  const io = new Server(httpServer);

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

test("socket reconnect restores only current team and conversation rooms", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const userIds: string[] = [];
  const conversationIds: string[] = [];
  const sockets: Socket[] = [];
  let teamId: string | undefined;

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
      ["reconnect_admin", "reconnect_member"].map((label) =>
        prisma.user.create({
          data: {
            username: `${label}_${suffix}`,
            email: `${label}_${suffix}@test.local`,
            ...(label === "reconnect_admin"
              ? { globalRole: GlobalRole.ADMIN }
              : {}),
          },
          select: { id: true },
        }),
      ),
    );
    const [admin, member] = users;
    userIds.push(...users.map((user) => user.id));

    const team = await prisma.team.create({
      data: {
        name: `Reconnect team ${suffix}`,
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

    const teamConversation = await prisma.conversation.create({
      data: {
        type: ConversationType.TEAM,
        teamId: team.id,
        name: team.name,
      },
      select: { id: true },
    });
    conversationIds.push(teamConversation.id);

    const directConversation = await prisma.conversation.create({
      data: {
        type: ConversationType.DIRECT,
        members: {
          create: [
            { userId: admin.id },
            { userId: member.id },
          ],
        },
      },
      select: { id: true },
    });
    conversationIds.push(directConversation.id);

    const expectedTeamRoom = teamRoom(team.id);
    const expectedTeamConversationRoom = conversationRoom(
      teamConversation.id,
    );
    const expectedDirectConversationRoom = conversationRoom(
      directConversation.id,
    );

    const firstSocket = await connectSocket(baseUrl, member.id);
    sockets.push(firstSocket);

    await Promise.all([
      waitForRoom(io, firstSocket, expectedTeamRoom),
      waitForRoom(io, firstSocket, expectedTeamConversationRoom),
      waitForRoom(io, firstSocket, expectedDirectConversationRoom),
    ]);

    const firstSocketId = firstSocket.id;
    assert(firstSocketId);
    firstSocket.close();

    const reconnectedSocket = await connectSocket(baseUrl, member.id);
    sockets.push(reconnectedSocket);

    assert.notEqual(reconnectedSocket.id, firstSocketId);
    await Promise.all([
      waitForRoom(io, reconnectedSocket, expectedTeamRoom),
      waitForRoom(io, reconnectedSocket, expectedTeamConversationRoom),
      waitForRoom(io, reconnectedSocket, expectedDirectConversationRoom),
    ]);

    reconnectedSocket.close();

    await prisma.teamMember.delete({
      where: {
        teamId_userId: {
          teamId: team.id,
          userId: member.id,
        },
      },
    });

    const socketAfterRemoval = await connectSocket(baseUrl, member.id);
    sockets.push(socketAfterRemoval);

    await waitForRoom(
      io,
      socketAfterRemoval,
      expectedDirectConversationRoom,
    );

    assert.equal(
      socketHasRoom(io, socketAfterRemoval, expectedTeamRoom),
      false,
    );
    assert.equal(
      socketHasRoom(
        io,
        socketAfterRemoval,
        expectedTeamConversationRoom,
      ),
      false,
    );
  } finally {
    for (const socket of sockets) {
      socket.close();
    }

    await new Promise<void>((resolve) => io.close(() => resolve()));
    app.set("io", null);

    if (teamId) {
      await prisma.team.deleteMany({ where: { id: teamId } });
    }

    if (conversationIds.length > 0) {
      await prisma.conversation.deleteMany({
        where: { id: { in: conversationIds } },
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
