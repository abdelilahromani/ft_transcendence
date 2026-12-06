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
import { ConversationType } from "../src/generated/prisma/enums";
import {
  conversationRoom,
  registerConversationSocket,
} from "../src/sockets/conversation.socket";
import { registerTeamSocket } from "../src/sockets/team.socket";
import { prisma } from "../src/utils/prisma";

type JoinConversationResponse =
  | { ok: true }
  | { ok: false; message: string };

type MessageCreatedEvent = {
  id: string;
  content: string;
  conversationId: string;
  senderId: string;
};

const jwtSecret = process.env.JWT_SECRET ?? "test-jwt-secret";
const frontendOrigin = process.env.FRONTEND_ORIGIN ?? "http://localhost:5173";

function attachTestSocketServer(httpServer: ReturnType<typeof createServer>) {
  const io = new Server(httpServer, {
    cors: {
      origin: frontendOrigin,
      credentials: true,
    },
  });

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
    registerConversationSocket(socket);
    registerTeamSocket(socket);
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

function joinConversation(socket: Socket, conversationId: string) {
  return new Promise<JoinConversationResponse>((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error("Timed out while joining the conversation")),
      2_000,
    );

    socket.emit(
      "conversation:join",
      { conversationId },
      (response: JoinConversationResponse) => {
        clearTimeout(timeout);
        resolve(response);
      },
    );
  });
}

function waitForMessage(socket: Socket) {
  return new Promise<MessageCreatedEvent>((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error("Timed out waiting for message:created")),
      2_000,
    );

    socket.once("message:created", (message: MessageCreatedEvent) => {
      clearTimeout(timeout);
      resolve(message);
    });
  });
}

test("message:created reaches authorized conversation members only", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const userIds: string[] = [];
  const sockets: Socket[] = [];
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
      ["socket_sender", "socket_recipient", "socket_outsider"].map((label) =>
        prisma.user.create({
          data: {
            username: `${label}_${suffix}`,
            email: `${label}_${suffix}@test.local`,
          },
          select: { id: true },
        }),
      ),
    );
    const [sender, recipient, outsider] = users;
    userIds.push(...users.map((user) => user.id));

    const conversation = await prisma.conversation.create({
      data: {
        type: ConversationType.DIRECT,
        members: {
          create: [{ userId: sender.id }, { userId: recipient.id }],
        },
      },
      select: { id: true },
    });
    conversationId = conversation.id;

    const senderSocket = await connectSocket(baseUrl, sender.id);
    const recipientSocket = await connectSocket(baseUrl, recipient.id);
    const outsiderSocket = await connectSocket(baseUrl, outsider.id);
    sockets.push(senderSocket, recipientSocket, outsiderSocket);

    // A non-function acknowledgement must not crash the Socket.IO server.
    senderSocket.emit("conversation:join", 1234, "not-a-function");
    senderSocket.emit("conversation:leave", 1234, 1234);
    senderSocket.emit("team:join", 1234, "not-a-function");
    senderSocket.emit("team:leave", 1234, 1234);

    assert.deepEqual(await joinConversation(senderSocket, "invalid-id"), {
      ok: false,
      message: "Invalid conversation ID",
    });
    assert.equal(senderSocket.connected, true);

    // Joining a valid room also works when no callback is supplied.
    senderSocket.emit("conversation:join", {
      conversationId: conversation.id,
    });
    for (let attempt = 0; attempt < 80; attempt++) {
      const joined = senderSocket.id
        ? io.sockets.sockets
            .get(senderSocket.id)
            ?.rooms.has(conversationRoom(conversation.id))
        : false;
      if (joined) break;
      await delay(25);
    }
    assert.equal(
      senderSocket.id
        ? io.sockets.sockets
            .get(senderSocket.id)
            ?.rooms.has(conversationRoom(conversation.id))
        : false,
      true,
    );

    assert.deepEqual(
      await joinConversation(senderSocket, conversation.id),
      { ok: true },
    );
    assert.deepEqual(
      await joinConversation(recipientSocket, conversation.id),
      { ok: true },
    );

    const outsiderJoin = await joinConversation(outsiderSocket, conversation.id);
    assert.equal(outsiderJoin.ok, false);
    if (!outsiderJoin.ok) {
      assert.equal(
        outsiderJoin.message,
        "You do not have access to this conversation",
      );
    }

    let outsiderReceivedMessage = false;
    outsiderSocket.once("message:created", () => {
      outsiderReceivedMessage = true;
    });

    const senderMessage = waitForMessage(senderSocket);
    const recipientMessage = waitForMessage(recipientSocket);
    const response = await fetch(
      `${baseUrl}/api/conversations/${conversation.id}/messages`,
      {
        method: "POST",
        headers: {
          cookie: `token=${jwt.sign({ userId: sender.id }, jwtSecret)}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ content: "Real-time test message" }),
      },
    );

    assert.equal(response.status, 201);
    const createdMessage = (await response.json()) as MessageCreatedEvent;
    const [senderEvent, recipientEvent] = await Promise.all([
      senderMessage,
      recipientMessage,
    ]);

    assert.equal(senderEvent.id, createdMessage.id);
    assert.equal(recipientEvent.id, createdMessage.id);
    assert.equal(recipientEvent.content, "Real-time test message");
    assert.equal(recipientEvent.conversationId, conversation.id);
    assert.equal(recipientEvent.senderId, sender.id);

    const persistedMessage = await prisma.message.findUnique({
      where: { id: createdMessage.id },
      select: { id: true },
    });
    assert.equal(persistedMessage?.id, createdMessage.id);

    await delay(100);
    assert.equal(outsiderReceivedMessage, false);
  } finally {
    for (const socket of sockets) {
      socket.close();
    }

    await new Promise<void>((resolve) => io.close(() => resolve()));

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
