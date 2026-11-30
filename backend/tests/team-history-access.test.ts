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
  TeamInvitationStatus,
  TeamMembershipEndReason,
  TeamRole,
} from "../src/generated/prisma/enums";
import {
  conversationRoom,
  registerConversationSocket,
} from "../src/sockets/conversation.socket";
import { restoreSocketMembershipRooms } from "../src/sockets/membership.socket";
import {
  registerTeamSocket,
  teamRoom,
} from "../src/sockets/team.socket";
import { prisma } from "../src/utils/prisma";

type RoomAcknowledgement =
  | { ok: true }
  | { ok: false; message: string };

const jwtSecret = "team-history-access-test-secret";
process.env.JWT_SECRET = jwtSecret;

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
    registerTeamSocket(socket);
    registerConversationSocket(socket);

    void restoreSocketMembershipRooms(socket).then(() => {
      socket.emit("test:membership-restored");
    });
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
      reject(new Error("Timed out while restoring socket memberships"));
    }, 2_000);

    socket.once("test:membership-restored", () => {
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

function authenticatedHeaders(userId: string) {
  return {
    cookie: `token=${jwt.sign({ userId }, jwtSecret)}`,
    "content-type": "application/json",
  };
}

test("historical membership never grants active team resources or socket rooms", async () => {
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

  async function request(
    path: string,
    userId: string,
    init: RequestInit = {},
  ) {
    return fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        ...authenticatedHeaders(userId),
        ...init.headers,
      },
    });
  }

  try {
    const [admin, formerMember] = await Promise.all(
      [
        { label: "history_access_admin", role: GlobalRole.ADMIN },
        { label: "history_access_former", role: GlobalRole.USER },
      ].map(({ label, role }) =>
        prisma.user.create({
          data: {
            username: `${label}_${suffix}`,
            email: `${label}_${suffix}@test.local`,
            globalRole: role,
          },
          select: { id: true },
        }),
      ),
    );
    userIds.push(admin.id, formerMember.id);

    const team = await prisma.team.create({
      data: {
        name: `History access ${suffix}`,
        createdById: admin.id,
        adminId: admin.id,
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

    const task = await prisma.task.create({
      data: {
        title: `Protected task ${suffix}`,
        teamId: team.id,
        createdById: admin.id,
      },
      select: { id: true },
    });

    await prisma.message.create({
      data: {
        content: "Protected team message",
        conversationId: conversation.id,
        senderId: admin.id,
      },
    });

    await prisma.teamMembershipHistory.create({
      data: {
        teamId: team.id,
        teamName: team.name,
        teamDescription: null,
        userId: formerMember.id,
        previousRole: TeamRole.MANAGER,
        joinedAt: new Date("2026-01-01T10:00:00.000Z"),
        endedAt: new Date("2026-02-01T10:00:00.000Z"),
        endedReason: TeamMembershipEndReason.LEFT,
      },
    });

    const legacyAcceptedInvitation = await prisma.teamInvitation.create({
      data: {
        teamId: team.id,
        inviterId: admin.id,
        inviteeId: formerMember.id,
        status: TeamInvitationStatus.ACCEPTED,
        respondedAt: new Date("2026-01-01T10:00:00.000Z"),
      },
    });

    assert.equal(
      await prisma.teamMember.count({
        where: { teamId: team.id, userId: formerMember.id },
      }),
      0,
    );

    const receivedInvitationsResponse = await request(
      "/api/team-invitations/me",
      formerMember.id,
    );
    assert.equal(receivedInvitationsResponse.status, 200);
    const receivedInvitations =
      (await receivedInvitationsResponse.json()) as Array<{
        id: string;
        status: TeamInvitationStatus;
      }>;
    assert.equal(
      receivedInvitations.some(
        ({ id, status }) =>
          id === legacyAcceptedInvitation.id &&
          status === TeamInvitationStatus.ACCEPTED,
      ),
      true,
    );

    const historyResponse = await request(
      "/api/teams/history",
      formerMember.id,
    );
    assert.equal(historyResponse.status, 200);
    const historyBody = (await historyResponse.json()) as {
      history: Array<{ team: { id: string } }>;
    };
    assert.deepEqual(
      historyBody.history.map((entry) => entry.team.id),
      [team.id],
    );

    const teamsResponse = await request("/api/teams", formerMember.id);
    assert.equal(teamsResponse.status, 200);
    const teamsBody = (await teamsResponse.json()) as {
      teams: Array<{ id: string }>;
    };
    assert.equal(teamsBody.teams.some(({ id }) => id === team.id), false);

    const teamResponse = await request(
      `/api/teams/${team.id}`,
      formerMember.id,
    );
    assert.equal(teamResponse.status, 403);

    const membersResponse = await request(
      `/api/teams/${team.id}/members`,
      formerMember.id,
    );
    assert.equal(membersResponse.status, 403);

    const invitationsResponse = await request(
      `/api/teams/${team.id}/invitations`,
      formerMember.id,
    );
    assert.equal(invitationsResponse.status, 403);

    const tasksResponse = await request(
      `/api/tasks?teamId=${team.id}`,
      formerMember.id,
    );
    assert.equal(tasksResponse.status, 200);
    const tasksBody = (await tasksResponse.json()) as {
      tasks: Array<{ id: string }>;
      filters: { teams: Array<{ id: string }> };
    };
    assert.deepEqual(tasksBody.tasks, []);
    assert.equal(
      tasksBody.filters.teams.some(({ id }) => id === team.id),
      false,
    );

    const taskResponse = await request(
      `/api/tasks/${task.id}`,
      formerMember.id,
    );
    assert.equal(taskResponse.status, 404);

    const createTaskResponse = await request(
      "/api/tasks",
      formerMember.id,
      {
        method: "POST",
        body: JSON.stringify({
          title: "History must not create this task",
          teamId: team.id,
        }),
      },
    );
    assert.equal(createTaskResponse.status, 403);

    const updateTaskResponse = await request(
      `/api/tasks/${task.id}`,
      formerMember.id,
      {
        method: "PUT",
        body: JSON.stringify({ title: "History must not update this task" }),
      },
    );
    assert.equal(updateTaskResponse.status, 404);

    const deleteTaskResponse = await request(
      `/api/tasks/${task.id}`,
      formerMember.id,
      { method: "DELETE" },
    );
    assert.equal(deleteTaskResponse.status, 404);

    const conversationsResponse = await request(
      "/api/conversations",
      formerMember.id,
    );
    assert.equal(conversationsResponse.status, 200);
    const conversationsBody = (await conversationsResponse.json()) as {
      conversations: Array<{ id: string }>;
    };
    assert.equal(
      conversationsBody.conversations.some(
        ({ id }) => id === conversation.id,
      ),
      false,
    );

    const createConversationResponse = await request(
      "/api/conversations/team",
      formerMember.id,
      {
        method: "POST",
        body: JSON.stringify({ teamId: team.id }),
      },
    );
    assert.equal(createConversationResponse.status, 403);

    const messagesResponse = await request(
      `/api/conversations/${conversation.id}/messages`,
      formerMember.id,
    );
    assert.equal(messagesResponse.status, 403);

    const createMessageResponse = await request(
      `/api/conversations/${conversation.id}/messages`,
      formerMember.id,
      {
        method: "POST",
        body: JSON.stringify({ content: "History must not send this" }),
      },
    );
    assert.equal(createMessageResponse.status, 403);

    const formerMemberSocket = await connectSocket(
      baseUrl,
      formerMember.id,
    );
    sockets.push(formerMemberSocket);

    assert.equal(
      socketHasRoom(io, formerMemberSocket, teamRoom(team.id)),
      false,
    );
    assert.equal(
      socketHasRoom(
        io,
        formerMemberSocket,
        conversationRoom(conversation.id),
      ),
      false,
    );

    assert.deepEqual(
      await joinRoom(formerMemberSocket, "team:join", {
        teamId: team.id,
      }),
      { ok: false, message: "You are not a member of this team" },
    );
    assert.deepEqual(
      await joinRoom(formerMemberSocket, "conversation:join", {
        conversationId: conversation.id,
      }),
      {
        ok: false,
        message: "You do not have access to this conversation",
      },
    );
  } finally {
    for (const socket of sockets) {
      socket.close();
    }

    await new Promise<void>((resolve) => io.close(() => resolve()));
    app.set("io", null);

    try {
      if (teamId) {
        await prisma.teamMembershipHistory.deleteMany({
          where: { teamId },
        });
        await prisma.team.deleteMany({ where: { id: teamId } });
      }

      if (userIds.length > 0) {
        await prisma.user.deleteMany({
          where: { id: { in: userIds } },
        });
      }
    } finally {
      await prisma.$disconnect();

      if (httpServer.listening) {
        await new Promise<void>((resolve, reject) => {
          httpServer.close((error) =>
            error ? reject(error) : resolve(),
          );
        });
      }
    }
  }
});
