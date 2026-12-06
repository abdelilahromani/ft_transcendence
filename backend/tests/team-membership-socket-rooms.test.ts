import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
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
  TeamMembershipEndReason,
  TeamRole,
} from "../src/generated/prisma/enums";
import {
  conversationRoom,
  registerConversationSocket,
} from "../src/sockets/conversation.socket";
import {
  registerPresenceSocket,
  userRoom,
} from "../src/sockets/presence.socket";
import { PresenceStore } from "../src/sockets/presence.store";
import {
  registerTeamSocket,
  teamRoom,
} from "../src/sockets/team.socket";
import { prisma } from "../src/utils/prisma";

type RoomAcknowledgement =
  | { ok: true }
  | { ok: false; message: string };

type TeamCacheEvent = {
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
    registerTeamSocket(socket);
    registerConversationSocket(socket);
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

function joinRoom(
  socket: Socket,
  event: "team:join" | "conversation:join",
  payload: { teamId: string } | { conversationId: string },
) {
  return new Promise<RoomAcknowledgement>((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error(`Timed out while emitting ${event}`)),
      2_000,
    );

    socket.emit(event, payload, (response: RoomAcknowledgement) => {
      clearTimeout(timeout);
      resolve(response);
    });
  });
}

function socketHasRoom(io: Server, socket: Socket, room: string) {
  assert(socket.id, "Connected socket must have an ID");
  return io.sockets.sockets.get(socket.id)?.rooms.has(room) ?? false;
}

function waitForMembershipChanged(socket: Socket) {
  return new Promise<TeamCacheEvent>((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error("Timed out waiting for team:membership-changed"));
    }, 2_000);

    socket.once("team:membership-changed", (payload: TeamCacheEvent) => {
      clearTimeout(timeout);
      resolve(payload);
    });
  });
}

function request(
  baseUrl: string,
  method: string,
  path: string,
  userId: string,
  body?: unknown,
) {
  return fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      cookie: `token=${jwt.sign({ userId }, jwtSecret)}`,
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

test("team membership changes synchronize active socket rooms", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const userIds: string[] = [];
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
      ["room_admin", "room_manager", "room_added", "room_leaver"].map((label) =>
        prisma.user.create({
          data: {
            username: `${label}_${suffix}`,
            email: `${label}_${suffix}@test.local`,
            ...(label === "room_admin" ? { globalRole: GlobalRole.ADMIN } : {}),
          },
          select: { id: true, username: true },
        }),
      ),
    );
    const [admin, manager, addedMember, leavingMember] = users;
    userIds.push(...users.map((user) => user.id));

    const team = await prisma.team.create({
      data: {
        name: `Socket room team ${suffix}`,
        createdById: admin.id,
        adminId: admin.id,
        members: {
          create: [
            { userId: manager.id, role: TeamRole.MANAGER },
            { userId: addedMember.id, role: TeamRole.MEMBER },
            { userId: leavingMember.id, role: TeamRole.MEMBER },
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

    const adminSocket = await connectSocket(baseUrl, admin.id);
    const managerSocket = await connectSocket(baseUrl, manager.id);
    const addedSocket = await connectSocket(baseUrl, addedMember.id);
    const leavingSocket = await connectSocket(baseUrl, leavingMember.id);
    sockets.push(adminSocket, managerSocket, addedSocket, leavingSocket);

    assert.deepEqual(
      await joinRoom(adminSocket, "team:join", { teamId: team.id }),
      { ok: true },
    );
    const uppercaseTeamId = { teamId: team.id.toUpperCase() };
    assert.equal(socketHasRoom(io, adminSocket, teamRoom(team.id)), true);
    assert.deepEqual(await adminSocket.timeout(2000).emitWithAck("team:leave", uppercaseTeamId), { ok: true });
    assert.equal(socketHasRoom(io, adminSocket, teamRoom(team.id)), false);
    assert.deepEqual(await joinRoom(adminSocket, "team:join", uppercaseTeamId), { ok: true });
    assert.equal(socketHasRoom(io, adminSocket, teamRoom(team.id)), true);
    assert.deepEqual(
      await joinRoom(managerSocket, "team:join", { teamId: team.id }),
      { ok: true },
    );

    assert.equal(
      socketHasRoom(io, addedSocket, userRoom(addedMember.id)),
      true,
    );
    assert.equal(socketHasRoom(io, addedSocket, teamRoom(team.id)), false);
    assert.equal(
      socketHasRoom(io, addedSocket, conversationRoom(conversation.id)),
      false,
    );

    assert.deepEqual(
      await joinRoom(addedSocket, "team:join", { teamId: team.id }),
      { ok: true },
    );
    assert.deepEqual(
      await joinRoom(addedSocket, "conversation:join", {
        conversationId: conversation.id,
      }),
      { ok: true },
    );
    assert.equal(socketHasRoom(io, addedSocket, teamRoom(team.id)), true);
    assert.equal(
      socketHasRoom(io, addedSocket, conversationRoom(conversation.id)),
      true,
    );

    assert.deepEqual(
      await joinRoom(leavingSocket, "team:join", { teamId: team.id }),
      { ok: true },
    );
    assert.deepEqual(
      await joinRoom(leavingSocket, "conversation:join", {
        conversationId: conversation.id,
      }),
      { ok: true },
    );

    const membersPath = `/api/teams/${team.id}/members`;
    const removedUserEvent = waitForMembershipChanged(addedSocket);
    const adminRemovalEvent = waitForMembershipChanged(adminSocket);
    const managerRemovalEvent = waitForMembershipChanged(managerSocket);
    const removeResponse = await request(
      baseUrl,
      "DELETE",
      `/api/teams/${team.id.toUpperCase()}/members/${addedMember.id.toUpperCase()}`,
      manager.id,
    );

    assert.equal(removeResponse.status, 204);
    assert.deepEqual(await removedUserEvent, { teamId: team.id });
    assert.deepEqual(await adminRemovalEvent, { teamId: team.id });
    assert.deepEqual(await managerRemovalEvent, { teamId: team.id });
    assert.equal(socketHasRoom(io, addedSocket, teamRoom(team.id)), false);
    assert.equal(
      socketHasRoom(io, addedSocket, conversationRoom(conversation.id)),
      false,
    );

    const leavingUserEvent = waitForMembershipChanged(leavingSocket);
    const adminLeaveEvent = waitForMembershipChanged(adminSocket);
    const managerLeaveEvent = waitForMembershipChanged(managerSocket);
    const leaveResponse = await request(
      baseUrl,
      "DELETE",
      `${membersPath}/me`,
      leavingMember.id,
    );

    assert.equal(leaveResponse.status, 204);
    assert.deepEqual(await leavingUserEvent, { teamId: team.id });
    assert.deepEqual(await adminLeaveEvent, { teamId: team.id });
    assert.deepEqual(await managerLeaveEvent, { teamId: team.id });
    assert.equal(socketHasRoom(io, leavingSocket, teamRoom(team.id)), false);
    assert.equal(
      socketHasRoom(io, leavingSocket, conversationRoom(conversation.id)),
      false,
    );

    const remainingMemberships = await prisma.teamMember.count({
      where: {
        teamId: team.id,
        userId: { in: [addedMember.id, leavingMember.id] },
      },
    });
    assert.equal(remainingMemberships, 0);

    const leavingHistory = await prisma.teamMembershipHistory.findFirst({
      where: {
        teamId: team.id,
        userId: leavingMember.id,
      },
    });
    assert.ok(leavingHistory);
    assert.equal(
      leavingHistory.endedReason,
      TeamMembershipEndReason.LEFT,
    );
    assert.equal(leavingHistory.endedById, null);
  } finally {
    for (const socket of sockets) {
      socket.close();
    }

    await new Promise<void>((resolve) => io.close(() => resolve()));
    app.set("io", null);

    if (teamId) {
      await prisma.teamMembershipHistory.deleteMany({ where: { teamId } });
      await prisma.team.deleteMany({ where: { id: teamId } });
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
