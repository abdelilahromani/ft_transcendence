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

test("self-deletion broadcasts to another connected account", async () => {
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

  async function createUser(label: string) {
    const user = await prisma.user.create({
      data: {
        username: `${label}_${suffix}`,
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

  try {
    const deletedUserId = await createUser("deleted_user");
    const observerId = await createUser("observer");
    const deletedUserSocket = await connect(deletedUserId);
    const observerSocket = await connect(observerId);

    const deletionEvent = new Promise<{ userId: string }>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("account:deleted not received")), 5_000);
      observerSocket.once("account:deleted", (payload: { userId: string }) => {
        clearTimeout(timeout);
        resolve(payload);
      });
    });
    const deletedUserDisconnected = new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Deleted user socket stayed connected")), 5_000);
      deletedUserSocket.once("disconnect", () => {
        clearTimeout(timeout);
        resolve();
      });
    });

    const response = await fetch(`${baseUrl}/api/users/me`, {
      method: "DELETE",
      headers: {
        cookie: `token=${jwt.sign({ userId: deletedUserId }, jwtSecret)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ confirmation: "DELETE" }),
    });

    assert.equal(response.status, 204);
    assert.deepEqual(await deletionEvent, { userId: deletedUserId });
    await deletedUserDisconnected;
    assert.equal(observerSocket.connected, true);
    assert.equal(await prisma.user.findUnique({ where: { id: deletedUserId } }), null);
  } finally {
    for (const client of clients) client.close();
    await new Promise<void>((resolve) => io.close(() => resolve()));
    app.set("io", previousIo);
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
    if (httpServer.listening) {
      await new Promise<void>((resolve, reject) => {
        httpServer.close((error) => error ? reject(error) : resolve());
      });
    }
  }
});