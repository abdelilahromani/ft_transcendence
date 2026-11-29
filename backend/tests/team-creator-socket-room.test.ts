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
import { registerPresenceSocket } from "../src/sockets/presence.socket";
import { PresenceStore } from "../src/sockets/presence.store";
import { registerTeamSocket } from "../src/sockets/team.socket";
import { prisma } from "../src/utils/prisma";

type TaskCreatedEvent = {
  id: string;
  title: string;
  teamId: string;
};

type CreatedTeam = {
  id: string;
  name: string;
};

const jwtSecret = process.env.JWT_SECRET ?? "test-jwt-secret";
const frontendOrigin =
  process.env.FRONTEND_ORIGIN ?? "http://localhost:5173";

function attachTestSocketServer(
  httpServer: ReturnType<typeof createServer>,
) {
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

function waitForTaskCreated(socket: Socket) {
  return new Promise<TaskCreatedEvent>((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error("Timed out waiting for task:created"));
    }, 2_000);

    socket.once("task:created", (task: TaskCreatedEvent) => {
      clearTimeout(timeout);
      resolve(task);
    });
  });
}

function authenticatedHeaders(userId: string) {
  return {
    cookie: `token=${jwt.sign({ userId }, jwtSecret)}`,
    "content-type": "application/json",
  };
}

test("a team creator receives task events without manually joining the team room", async () => {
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
      ["team_creator", "team_outsider"].map((label) =>
        prisma.user.create({
          data: {
            username: `${label}_${suffix}`,
            email: `${label}_${suffix}@test.local`,
            ...(label === "team_creator" ? { globalRole: "ADMIN" } : {}),
          },
          select: { id: true },
        }),
      ),
    );
    const [creator, outsider] = users;
    userIds.push(...users.map((user) => user.id));

    const creatorSocket = await connectSocket(baseUrl, creator.id);
    const outsiderSocket = await connectSocket(baseUrl, outsider.id);
    sockets.push(creatorSocket, outsiderSocket);

    const createTeamResponse = await fetch(`${baseUrl}/api/teams`, {
      method: "POST",
      headers: authenticatedHeaders(creator.id),
      body: JSON.stringify({ name: `Auto-join team ${suffix}` }),
    });

    assert.equal(createTeamResponse.status, 201);
    const team = (await createTeamResponse.json()) as CreatedTeam;
    teamId = team.id;

    let outsiderReceivedTask = false;
    outsiderSocket.on("task:created", () => {
      outsiderReceivedTask = true;
    });
    const creatorTaskCreated = waitForTaskCreated(creatorSocket);

    const createTaskResponse = await fetch(`${baseUrl}/api/tasks`, {
      method: "POST",
      headers: authenticatedHeaders(creator.id),
      body: JSON.stringify({
        title: "Created without team:join",
        teamId: team.id,
      }),
    });

    assert.equal(createTaskResponse.status, 201);
    const createdBody = (await createTaskResponse.json()) as {
      task: TaskCreatedEvent;
    };
    const creatorEvent = await creatorTaskCreated;

    assert.equal(creatorEvent.id, createdBody.task.id);
    assert.equal(creatorEvent.teamId, team.id);
    assert.equal(creatorEvent.title, "Created without team:join");

    await delay(100);
    assert.equal(outsiderReceivedTask, false);
  } finally {
    for (const socket of sockets) {
      socket.close();
    }

    await new Promise<void>((resolve) => io.close(() => resolve()));

    if (teamId) {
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
        httpServer.close((error) =>
          error ? reject(error) : resolve(),
        );
      });
    }
  }
});
