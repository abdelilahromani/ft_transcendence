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
import { registerTeamSocket } from "../src/sockets/team.socket";
import { userRoom } from "../src/sockets/presence.socket";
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

type NotificationEvent = {
  id: string;
  recipientId: string;
  actorId: string | null;
  eventType: string;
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
    void socket.join(userRoom(socket.data.userId));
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

function waitForNotificationEvent(socket: Socket) {
  return new Promise<NotificationEvent>((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error("Timed out waiting for notification:created")),
      5_000,
    );

    socket.once("notification:created", (notification: NotificationEvent) => {
      clearTimeout(timeout);
      resolve(notification);
    });
  });
}

test("task events and recipient notifications reach authorized users", async () => {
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
      ["task_admin", "task_member", "task_outsider"].map((label) =>
        prisma.user.create({
          data: {
            username: `${label}_${suffix}`,
            email: `${label}_${suffix}@test.local`,
            ...(label === "task_admin" ? { globalRole: GlobalRole.ADMIN } : {}),
          },
          select: { id: true },
        }),
      ),
    );
    const [admin, member, outsider] = users;
    userIds.push(...users.map((user) => user.id));

    const team = await prisma.team.create({
      data: {
        name: `Task socket test ${suffix}`,
        createdById: admin.id,
        adminId: admin.id,
        members: {
          create: [
            { userId: member.id, role: TeamRole.MEMBER },
          ],
        },
      },
      select: { id: true },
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
    if (!outsiderJoin.ok) {
      assert.equal(outsiderJoin.message, "You are not a member of this team");
    }

    let outsiderReceivedTaskEvent = false;
    let outsiderReceivedNotification = false;
    let adminReceivedNotification = false;
    outsiderSocket.on("notification:created", () => {
      outsiderReceivedNotification = true;
    });
    adminSocket.on("notification:created", () => {
      adminReceivedNotification = true;
    });
    for (const event of [
      "task:created",
      "task:updated",
      "task:deleted",
    ] as const) {
      outsiderSocket.on(event, () => {
        outsiderReceivedTaskEvent = true;
      });
    }

    const memberAssigned = waitForNotificationEvent(memberSocket);
    const adminCreated = waitForTaskEvent(adminSocket, "task:created");
    const memberCreated = waitForTaskEvent(memberSocket, "task:created");
    const createResponse = await fetch(`${baseUrl}/api/tasks`, {
      method: "POST",
      headers: {
        cookie: `token=${jwt.sign({ userId: admin.id }, jwtSecret)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        title: "Real-time task",
        assigneeId: member.id,
        teamId: team.id,
      }),
    });

    assert.equal(createResponse.status, 201);
    const createdBody = (await createResponse.json()) as { task: TaskEvent };
    const [adminCreatedEvent, memberCreatedEvent] = await Promise.all([
      adminCreated,
      memberCreated,
    ]);
    assert.equal(adminCreatedEvent.id, createdBody.task.id);
    assert.equal(memberCreatedEvent.id, createdBody.task.id);
    assert.equal(memberCreatedEvent.teamId, team.id);
    const assignedNotification = await memberAssigned;
    assert.equal(assignedNotification.eventType, "TASK_ASSIGNED");
    assert.equal(assignedNotification.recipientId, member.id);
    assert.equal(assignedNotification.actorId, admin.id);

    const memberTaskUpdated = waitForNotificationEvent(memberSocket);
    const adminUpdated = waitForTaskEvent(adminSocket, "task:updated");
    const memberUpdated = waitForTaskEvent(memberSocket, "task:updated");
    const updateResponse = await fetch(
      `${baseUrl}/api/tasks/${createdBody.task.id}`,
      {
        method: "PUT",
        headers: {
          cookie: `token=${jwt.sign({ userId: admin.id }, jwtSecret)}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ status: "IN_PROGRESS" }),
      },
    );

    assert.equal(updateResponse.status, 200);
    const [adminUpdatedEvent, memberUpdatedEvent] = await Promise.all([
      adminUpdated,
      memberUpdated,
    ]);
    assert.equal(adminUpdatedEvent.status, "IN_PROGRESS");
    assert.equal(memberUpdatedEvent.status, "IN_PROGRESS");
    assert.equal((await memberTaskUpdated).eventType, "TASK_UPDATED");

    const memberUnassigned = waitForNotificationEvent(memberSocket);
    const unassignResponse = await fetch(
      `${baseUrl}/api/tasks/${createdBody.task.id}`,
      {
        method: "PUT",
        headers: {
          cookie: `token=${jwt.sign({ userId: admin.id }, jwtSecret)}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ assigneeId: null }),
      },
    );
    assert.equal(unassignResponse.status, 200);
    assert.equal((await memberUnassigned).eventType, "TASK_UNASSIGNED");

    const memberReassigned = waitForNotificationEvent(memberSocket);
    const reassignResponse = await fetch(
      `${baseUrl}/api/tasks/${createdBody.task.id}`,
      {
        method: "PUT",
        headers: {
          cookie: `token=${jwt.sign({ userId: admin.id }, jwtSecret)}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ assigneeId: member.id }),
      },
    );
    assert.equal(reassignResponse.status, 200);
    assert.equal((await memberReassigned).eventType, "TASK_ASSIGNED");

    const memberTaskDeleted = waitForNotificationEvent(memberSocket);
    const adminDeleted = waitForTaskEvent(adminSocket, "task:deleted");
    const memberDeleted = waitForTaskEvent(memberSocket, "task:deleted");
    const deleteResponse = await fetch(
      `${baseUrl}/api/tasks/${createdBody.task.id}`,
      {
        method: "DELETE",
        headers: {
          cookie: `token=${jwt.sign({ userId: admin.id }, jwtSecret)}`,
        },
      },
    );

    assert.equal(deleteResponse.status, 200);
    const [adminDeletedEvent, memberDeletedEvent] = await Promise.all([
      adminDeleted,
      memberDeleted,
    ]);
    assert.equal(adminDeletedEvent.id, createdBody.task.id);
    assert.equal(memberDeletedEvent.id, createdBody.task.id);
    assert.equal((await memberTaskDeleted).eventType, "TASK_DELETED");

    const memberUnassignedCreated = waitForNotificationEvent(memberSocket);
    const unassignedCreateResponse = await fetch(`${baseUrl}/api/tasks`, {
      method: "POST",
      headers: {
        cookie: `token=${jwt.sign({ userId: admin.id }, jwtSecret)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ title: "Unassigned team task", teamId: team.id }),
    });
    assert.equal(unassignedCreateResponse.status, 201);
    const unassignedBody = (await unassignedCreateResponse.json()) as {
      task: TaskEvent;
    };
    const createdAlert = await memberUnassignedCreated;
    assert.equal(createdAlert.eventType, "TASK_CREATED");
    assert.equal(createdAlert.recipientId, member.id);

    const memberUnassignedUpdated = waitForNotificationEvent(memberSocket);
    const unassignedUpdateResponse = await fetch(
      `${baseUrl}/api/tasks/${unassignedBody.task.id}`,
      {
        method: "PUT",
        headers: {
          cookie: `token=${jwt.sign({ userId: admin.id }, jwtSecret)}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ title: "Updated unassigned team task" }),
      },
    );
    assert.equal(unassignedUpdateResponse.status, 200);
    const updatedAlert = await memberUnassignedUpdated;
    assert.equal(updatedAlert.eventType, "TASK_UPDATED");
    assert.equal(updatedAlert.recipientId, member.id);

    const noChangeResponse = await fetch(
      `${baseUrl}/api/tasks/${unassignedBody.task.id}`,
      {
        method: "PUT",
        headers: {
          cookie: `token=${jwt.sign({ userId: admin.id }, jwtSecret)}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ title: "Updated unassigned team task" }),
      },
    );
    assert.equal(noChangeResponse.status, 200);
    assert.equal(
      await prisma.notification.count({
        where: {
          recipientId: member.id,
          eventType: { in: ["TASK_CREATED", "TASK_UPDATED"] },
          targetPath: `/app/teams/${team.id}/tasks`,
        },
      }),
      2,
    );

    const memberUnassignedDeleted = waitForNotificationEvent(memberSocket);
    const unassignedDeleteResponse = await fetch(
      `${baseUrl}/api/tasks/${unassignedBody.task.id}`,
      {
        method: "DELETE",
        headers: {
          cookie: `token=${jwt.sign({ userId: admin.id }, jwtSecret)}`,
        },
      },
    );
    assert.equal(unassignedDeleteResponse.status, 200);
    const deletedAlert = await memberUnassignedDeleted;
    assert.equal(deletedAlert.eventType, "TASK_DELETED");
    assert.equal(deletedAlert.recipientId, member.id);

    const savedNotifications = await prisma.notification.findMany({
      where: { recipientId: member.id },
      orderBy: { createdAt: "asc" },
    });
    assert.deepEqual(
      savedNotifications.map((notification) => notification.eventType).sort(),
      [
        "TASK_ASSIGNED",
        "TASK_ASSIGNED",
        "TASK_CREATED",
        "TASK_DELETED",
        "TASK_DELETED",
        "TASK_UNASSIGNED",
        "TASK_UPDATED",
        "TASK_UPDATED",
      ],
    );

    const deletedTask = await prisma.task.findUnique({
      where: { id: createdBody.task.id },
    });
    assert.equal(deletedTask, null);

    await delay(100);
    assert.equal(outsiderReceivedTaskEvent, false);
    assert.equal(outsiderReceivedNotification, false);
    assert.equal(adminReceivedNotification, false);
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
