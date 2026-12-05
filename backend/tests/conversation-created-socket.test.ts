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
import { GlobalRole, TeamRole } from "../src/generated/prisma/enums";
import { registerPresenceSocket } from "../src/sockets/presence.socket";
import { PresenceStore } from "../src/sockets/presence.store";
import { registerTeamSocket } from "../src/sockets/team.socket";
import { prisma } from "../src/utils/prisma";

type ConversationCreatedEvent = {
  id: string;
  type: "DIRECT" | "TEAM";
  members: Array<{
    userId: string;
  }>;
};

type MessageCreatedEvent = {
  id: string;
  conversationId: string;
  content: string;
};

type TeamConversationCreatedEvent = {
  id: string;
  type: "TEAM";
  name: string | null;
  teamId: string;
};

type TeamRoomResponse =
  | { ok: true }
  | { ok: false; message: string };

const jwtSecret = process.env.JWT_SECRET ?? "test-jwt-secret";
const frontendOrigin = process.env.FRONTEND_ORIGIN ?? "http://localhost:5173";

function attachTestSocketServer(httpServer: ReturnType<typeof createServer>) {
  const io = new Server(httpServer, {
    cors: {
      origin: frontendOrigin,
      credentials: true,
    },
  });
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
  });

  return io;
}

function connectSocket(baseUrl: string, userId: string) {
  const socket = createSocketClient(baseUrl, {
    transports: ["websocket"],
    forceNew: true,
    reconnection: false,
    autoConnect: false,
    extraHeaders: {
      cookie: `token=${jwt.sign({ userId }, jwtSecret)}`,
    },
  });

  return new Promise<Socket>((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.close();
      reject(new Error("Timed out while connecting the socket client"));
    }, 2_000);

    socket.once("presence:snapshot", () => {
      clearTimeout(timeout);
      resolve(socket);
    });
    socket.once("connect_error", (error) => {
      clearTimeout(timeout);
      socket.close();
      reject(error);
    });
    socket.connect();
  });
}

function waitForEvent<T>(socket: Socket, event: string) {
  return new Promise<T>((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error(`Timed out waiting for ${event}`)),
      2_000,
    );

    socket.once(event, (payload: T) => {
      clearTimeout(timeout);
      resolve(payload);
    });
  });
}

function joinTeam(socket: Socket, teamId: string) {
  return new Promise<TeamRoomResponse>((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error("Timed out while joining the team room")),
      2_000,
    );

    socket.emit(
      "team:join",
      { teamId },
      (response: TeamRoomResponse) => {
        clearTimeout(timeout);
        resolve(response);
      },
    );
  });
}

test("a direct chat opened with an uppercase UUID reaches both participants and is reused", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const userIds: string[] = [];
  const sockets: Socket[] = [];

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
      ["conversation_sender", "conversation_recipient", "conversation_outsider"].map(
        (label) =>
          prisma.user.create({
            data: {
              id: `a${randomUUID().slice(1)}`,
              username: `${label}_${suffix}`,
              email: `${label}_${suffix}@test.local`,
            },
            select: { id: true },
          }),
      ),
    );
    const [sender, recipient, outsider] = users;
    userIds.push(...users.map((user) => user.id));

    const openDirectChat = (recipientId: string) =>
      fetch(`${baseUrl}/api/conversations/direct`, {
        method: "POST",
        headers: {
          cookie: `token=${jwt.sign({ userId: sender.id }, jwtSecret)}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ recipientId }),
      });

    const selfResponse = await openDirectChat(sender.id.toUpperCase());
    assert.equal(selfResponse.status, 400);
    assert.deepEqual(await selfResponse.json(), {
      message: "You cannot start a conversation with yourself",
    });

    const senderSocket = await connectSocket(baseUrl, sender.id);
    const recipientSocket = await connectSocket(baseUrl, recipient.id);
    const outsiderSocket = await connectSocket(baseUrl, outsider.id);
    sockets.push(senderSocket, recipientSocket, outsiderSocket);

    let senderEventCount = 0;
    let recipientEventCount = 0;
    let outsiderEventCount = 0;
    senderSocket.on("conversation:created", () => senderEventCount++);
    recipientSocket.on("conversation:created", () => recipientEventCount++);
    outsiderSocket.on("conversation:created", () => outsiderEventCount++);

    const senderCreated = waitForEvent<ConversationCreatedEvent>(
      senderSocket,
      "conversation:created",
    );
    const recipientCreated = waitForEvent<ConversationCreatedEvent>(
      recipientSocket,
      "conversation:created",
    );

    const createResponse = await openDirectChat(recipient.id.toUpperCase());

    assert.equal(createResponse.status, 201);
    const createdConversation =
      (await createResponse.json()) as ConversationCreatedEvent;

    const [senderEvent, recipientEvent] = await Promise.all([
      senderCreated,
      recipientCreated,
    ]);
    assert.equal(senderEvent.id, createdConversation.id);
    assert.equal(recipientEvent.id, createdConversation.id);
    assert.deepEqual(
      new Set(recipientEvent.members.map((member) => member.userId)),
      new Set([sender.id, recipient.id]),
    );

    const recipientMessage = waitForEvent<MessageCreatedEvent>(
      recipientSocket,
      "message:created",
    );
    const messageResponse = await fetch(
      `${baseUrl}/api/conversations/${createdConversation.id}/messages`,
      {
        method: "POST",
        headers: {
          cookie: `token=${jwt.sign({ userId: sender.id }, jwtSecret)}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ content: "First direct message" }),
      },
    );

    assert.equal(messageResponse.status, 201);
    const messageEvent = await recipientMessage;
    assert.equal(messageEvent.conversationId, createdConversation.id);
    assert.equal(messageEvent.content, "First direct message");

    const existingResponse = await openDirectChat(recipient.id);

    assert.equal(existingResponse.status, 200);
    assert.equal(
      ((await existingResponse.json()) as ConversationCreatedEvent).id,
      createdConversation.id,
    );

    await delay(100);
    assert.equal(senderEventCount, 1);
    assert.equal(recipientEventCount, 1);
    assert.equal(outsiderEventCount, 0);
  } finally {
    for (const socket of sockets) {
      socket.close();
    }

    await new Promise<void>((resolve) => io.close(() => resolve()));

    if (userIds.length > 0) {
      await prisma.conversation.deleteMany({
        where: {
          type: "DIRECT",
          members: { some: { userId: { in: userIds } } },
        },
      });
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

test("conversation:created reaches team members and joins their sockets", async () => {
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
      ["team_chat_admin", "team_chat_member", "team_chat_outsider"].map(
        (label) =>
          prisma.user.create({
            data: {
              username: `${label}_${suffix}`,
              email: `${label}_${suffix}@test.local`,
              ...(label === "team_chat_admin"
                ? { globalRole: GlobalRole.ADMIN }
                : {}),
            },
            select: { id: true },
          }),
      ),
    );
    const [admin, member, outsider] = users;
    userIds.push(...users.map((user) => user.id));

    const team = await prisma.team.create({
      data: {
        name: `Team chat ${suffix}`,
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

    const adminSocket = await connectSocket(baseUrl, admin.id);
    const memberSocket = await connectSocket(baseUrl, member.id);
    const outsiderSocket = await connectSocket(baseUrl, outsider.id);
    sockets.push(adminSocket, memberSocket, outsiderSocket);

    assert.deepEqual(await joinTeam(adminSocket, team.id), { ok: true });
    assert.deepEqual(await joinTeam(memberSocket, team.id), { ok: true });

    const outsiderJoin = await joinTeam(outsiderSocket, team.id);
    assert.equal(outsiderJoin.ok, false);

    let adminEventCount = 0;
    let memberEventCount = 0;
    let outsiderEventCount = 0;
    adminSocket.on("conversation:created", () => adminEventCount++);
    memberSocket.on("conversation:created", () => memberEventCount++);
    outsiderSocket.on("conversation:created", () => outsiderEventCount++);

    const adminCreated = waitForEvent<TeamConversationCreatedEvent>(
      adminSocket,
      "conversation:created",
    );
    const memberCreated = waitForEvent<TeamConversationCreatedEvent>(
      memberSocket,
      "conversation:created",
    );

    const createResponse = await fetch(
      `${baseUrl}/api/conversations/team`,
      {
        method: "POST",
        headers: {
          cookie: `token=${jwt.sign({ userId: admin.id }, jwtSecret)}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ teamId: team.id }),
      },
    );

    assert.equal(createResponse.status, 201);
    const createdConversation =
      (await createResponse.json()) as TeamConversationCreatedEvent;
    const [adminEvent, memberEvent] = await Promise.all([
      adminCreated,
      memberCreated,
    ]);

    assert.equal(adminEvent.id, createdConversation.id);
    assert.equal(memberEvent.id, createdConversation.id);
    assert.equal(memberEvent.teamId, team.id);
    assert.equal(memberEvent.name, team.name);

    const memberMessage = waitForEvent<MessageCreatedEvent>(
      memberSocket,
      "message:created",
    );
    const messageResponse = await fetch(
      `${baseUrl}/api/conversations/${createdConversation.id}/messages`,
      {
        method: "POST",
        headers: {
          cookie: `token=${jwt.sign({ userId: admin.id }, jwtSecret)}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ content: "First team message" }),
      },
    );

    assert.equal(messageResponse.status, 201);
    const messageEvent = await memberMessage;
    assert.equal(messageEvent.conversationId, createdConversation.id);
    assert.equal(messageEvent.content, "First team message");

    const existingResponse = await fetch(
      `${baseUrl}/api/conversations/team`,
      {
        method: "POST",
        headers: {
          cookie: `token=${jwt.sign({ userId: admin.id }, jwtSecret)}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ teamId: team.id }),
      },
    );

    assert.equal(existingResponse.status, 200);
    assert.equal(
      ((await existingResponse.json()) as TeamConversationCreatedEvent).id,
      createdConversation.id,
    );

    await delay(100);
    assert.equal(adminEventCount, 1);
    assert.equal(memberEventCount, 1);
    assert.equal(outsiderEventCount, 0);
  } finally {
    for (const socket of sockets) {
      socket.close();
    }

    await new Promise<void>((resolve) => io.close(() => resolve()));

    if (teamId) {
      await prisma.team.deleteMany({
        where: { id: teamId },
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
