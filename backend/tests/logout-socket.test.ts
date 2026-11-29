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
import { userRoom } from "../src/sockets/presence.socket";
import { prisma } from "../src/utils/prisma";

const jwtSecret = process.env.JWT_SECRET ?? "logout-socket-test-secret";
process.env.JWT_SECRET = jwtSecret;

function attachTestSocketServer(
  httpServer: ReturnType<typeof createServer>,
) {
  const io = new Server(httpServer);

  io.use((socket, next) => {
    const cookieHeader = socket.handshake.headers.cookie;
    const token = cookieHeader
      ? parseCookie(cookieHeader).token
      : undefined;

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
    void socket.join(userRoom(socket.data.userId));
  });

  app.set("io", io);
  return io;
}

function connectSocket(baseUrl: string, token: string) {
  return new Promise<Socket>((resolve, reject) => {
    const socket = createSocketClient(baseUrl, {
      transports: ["websocket"],
      forceNew: true,
      reconnection: false,
      extraHeaders: {
        cookie: `token=${token}`,
      },
    });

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

function waitForDisconnect(socket: Socket) {
  return new Promise<string>((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.off("disconnect", handleDisconnect);
      reject(new Error("Timed out waiting for socket disconnection"));
    }, 2_000);

    const handleDisconnect = (reason: string) => {
      clearTimeout(timeout);
      resolve(reason);
    };

    socket.once("disconnect", handleDisconnect);
  });
}

test("logout clears the cookie and disconnects all user sockets", async () => {
  const httpServer = createServer(app);
  const io = attachTestSocketServer(httpServer);
  const sockets: Socket[] = [];
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const user = await prisma.user.create({
    data: {
      username: `logout_socket_${suffix}`,
      email: `logout_socket_${suffix}@test.local`,
    },
    select: { id: true },
  });

  await new Promise<void>((resolve) =>
    httpServer.listen(0, "127.0.0.1", resolve),
  );

  const address = httpServer.address();
  assert(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const userId = user.id;
  const token = jwt.sign({ userId }, jwtSecret);

  try {
    const firstSocket = await connectSocket(baseUrl, token);
    const secondSocket = await connectSocket(baseUrl, token);
    sockets.push(firstSocket, secondSocket);

    const firstDisconnected = waitForDisconnect(firstSocket);
    const secondDisconnected = waitForDisconnect(secondSocket);

    const response = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: {
        cookie: `token=${token}`,
      },
    });

    assert.equal(response.status, 204);
    assert.match(
      response.headers.get("set-cookie") ?? "",
      /^token=;/,
    );
    assert.equal(await firstDisconnected, "io server disconnect");
    assert.equal(await secondDisconnected, "io server disconnect");
    assert.equal(firstSocket.connected, false);
    assert.equal(secondSocket.connected, false);
    assert.equal(
      (await io.in(userRoom(userId)).fetchSockets()).length,
      0,
    );
  } finally {
    for (const socket of sockets) {
      socket.close();
    }

    app.set("io", null);
    await new Promise<void>((resolve) => io.close(() => resolve()));

    if (httpServer.listening) {
      await new Promise<void>((resolve, reject) => {
        httpServer.close((error) =>
          error ? reject(error) : resolve(),
        );
      });
    }

    await prisma.user.deleteMany({ where: { id: userId } });
  }
});

test("logout requires an authenticated request", async () => {
  const httpServer = createServer(app);

  await new Promise<void>((resolve) =>
    httpServer.listen(0, "127.0.0.1", resolve),
  );

  const address = httpServer.address();
  assert(address && typeof address !== "string");

  try {
    const response = await fetch(
      `http://127.0.0.1:${address.port}/api/auth/logout`,
      { method: "POST" },
    );

    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), {
      message: "Authentication required",
    });
  } finally {
    if (httpServer.listening) {
      await new Promise<void>((resolve, reject) => {
        httpServer.close((error) =>
          error ? reject(error) : resolve(),
        );
      });
    }
  }
});
