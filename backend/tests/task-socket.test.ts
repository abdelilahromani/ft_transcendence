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
import { TeamRole } from "../src/generated/prisma/enums";
import { registerTeamSocket } from "../src/sockets/team.socket";
import { prisma } from "../src/utils/prisma";

type TeamRoomResponse =
  | { ok: true }
  | { ok: false; message: string };

type TaskEvent = {
  id: string;
  title: string;
  status: "TODO" | "IN_PROGRESS" | "DONE";
  teamId: string;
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

function waitForTaskEvent(
  socket: Socket,
  event: "task:created" | "task:updated" | "task:deleted",
) {
  return new Promise<TaskEvent>((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error(`Timed out waiting for ${event}`)),
      2_000,
    );

    socket.once(event, (task: TaskEvent) => {
      clearTimeout(timeout);
      resolve(task);
    });
  });
}

test("task events reach authorized team members only", async () => {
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
      ["task_owner", "task_member", "task_outsider"].map((label) =>
        prisma.user.create({
          data: {
            username: `${label}_${suffix}`,
            email: `${label}_${suffix}@test.local`,
          },
          select: { id: true },
        }),
      ),
    );
    const [owner, member, outsider] = users;
    userIds.push(...users.map((user) => user.id));

    const team = await prisma.team.create({
      data: {
        name: `Task socket test ${suffix}`,
        createdById: owner.id,
        members: {
          create: [
            { userId: owner.id, role: TeamRole.OWNER },
            { userId: member.id, role: TeamRole.MEMBER },
          ],
        },
      },
      select: { id: true },
    });
    teamId = team.id;

    const ownerSocket = await connectSocket(baseUrl, owner.id);
    const memberSocket = await connectSocket(baseUrl, member.id);
    const outsiderSocket = await connectSocket(baseUrl, outsider.id);
    sockets.push(ownerSocket, memberSocket, outsiderSocket);

    assert.deepEqual(await joinTeam(ownerSocket, team.id), { ok: true });
    assert.deepEqual(await joinTeam(memberSocket, team.id), { ok: true });

    const outsiderJoin = await joinTeam(outsiderSocket, team.id);
    assert.equal(outsiderJoin.ok, false);
    if (!outsiderJoin.ok) {
      assert.equal(outsiderJoin.message, "You are not a member of this team");
    }

    let outsiderReceivedTaskEvent = false;
    for (const event of [
      "task:created",
      "task:updated",
      "task:deleted",
    ] as const) {
      outsiderSocket.on(event, () => {
        outsiderReceivedTaskEvent = true;
      });
    }

    const ownerCreated = waitForTaskEvent(ownerSocket, "task:created");
    const memberCreated = waitForTaskEvent(memberSocket, "task:created");
    const createResponse = await fetch(`${baseUrl}/api/tasks`, {
      method: "POST",
      headers: {
        cookie: `token=${jwt.sign({ userId: owner.id }, jwtSecret)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        title: "Real-time task",
        teamId: team.id,
      }),
    });

    assert.equal(createResponse.status, 201);
    const createdBody = (await createResponse.json()) as { task: TaskEvent };
    const [ownerCreatedEvent, memberCreatedEvent] = await Promise.all([
      ownerCreated,
      memberCreated,
    ]);
    assert.equal(ownerCreatedEvent.id, createdBody.task.id);
    assert.equal(memberCreatedEvent.id, createdBody.task.id);
    assert.equal(memberCreatedEvent.teamId, team.id);

    const ownerUpdated = waitForTaskEvent(ownerSocket, "task:updated");
    const memberUpdated = waitForTaskEvent(memberSocket, "task:updated");
    const updateResponse = await fetch(
      `${baseUrl}/api/tasks/${createdBody.task.id}`,
      {
        method: "PUT",
        headers: {
          cookie: `token=${jwt.sign({ userId: owner.id }, jwtSecret)}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ status: "IN_PROGRESS" }),
      },
    );

    assert.equal(updateResponse.status, 200);
    const [ownerUpdatedEvent, memberUpdatedEvent] = await Promise.all([
      ownerUpdated,
      memberUpdated,
    ]);
    assert.equal(ownerUpdatedEvent.status, "IN_PROGRESS");
    assert.equal(memberUpdatedEvent.status, "IN_PROGRESS");

    const ownerDeleted = waitForTaskEvent(ownerSocket, "task:deleted");
    const memberDeleted = waitForTaskEvent(memberSocket, "task:deleted");
    const deleteResponse = await fetch(
      `${baseUrl}/api/tasks/${createdBody.task.id}`,
      {
        method: "DELETE",
        headers: {
          cookie: `token=${jwt.sign({ userId: owner.id }, jwtSecret)}`,
        },
      },
    );

    assert.equal(deleteResponse.status, 200);
    const [ownerDeletedEvent, memberDeletedEvent] = await Promise.all([
      ownerDeleted,
      memberDeleted,
    ]);
    assert.equal(ownerDeletedEvent.id, createdBody.task.id);
    assert.equal(memberDeletedEvent.id, createdBody.task.id);

    const deletedTask = await prisma.task.findUnique({
      where: { id: createdBody.task.id },
    });
    assert.equal(deletedTask, null);

    await delay(100);
    assert.equal(outsiderReceivedTaskEvent, false);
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
        httpServer.close((error) => (error ? reject(error) : resolve()));
      });
    }
  }
});
