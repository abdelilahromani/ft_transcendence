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
} from "../src/generated/prisma/enums";
import {
  registerConversationSocket,
  conversationRoom,
} from "../src/sockets/conversation.socket";
import { restoreSocketMembershipRooms } from "../src/sockets/membership.socket";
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

type InvitationResponse = {
  id: string;
  teamId: string;
  status: string;
};

type TaskCreatedEvent = {
  id: string;
  teamId: string;
  title: string;
};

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
    void restoreSocketMembershipRooms(socket);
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

async function readJson<T>(response: Response): Promise<T> {
  return response.json() as Promise<T>;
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

function waitForTeamCacheEvent(
  socket: Socket,
  event: "team:invitation-changed" | "team:membership-changed",
) {
  return new Promise<TeamCacheEvent>((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error(`Timed out waiting for ${event}`));
    }, 2_000);

    socket.once(event, (payload: TeamCacheEvent) => {
      clearTimeout(timeout);
      resolve(payload);
    });
  });
}

test("accepting an invitation grants active sockets team access", async () => {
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
    const [admin, invitee] = await Promise.all(
      ["socket_invitation_admin", "socket_invitation_invitee"].map(
        (label) =>
          prisma.user.create({
            data: {
              username: `${label}_${suffix}`,
              email: `${label}_${suffix}@test.local`,
              ...(label === "socket_invitation_admin"
                ? { globalRole: GlobalRole.ADMIN }
                : {}),
            },
            select: { id: true },
          }),
      ),
    );
    userIds.push(admin.id, invitee.id);

    const team = await prisma.team.create({
      data: {
        name: `Invitation socket team ${suffix}`,
        createdById: admin.id,
        adminId: admin.id,
      },
      select: { id: true },
    });
    teamId = team.id;

    const conversation = await prisma.conversation.create({
      data: {
        type: ConversationType.TEAM,
        teamId: team.id,
        name: `Invitation socket team ${suffix}`,
      },
      select: { id: true },
    });

    const inviteeSocket = await connectSocket(baseUrl, invitee.id);
    sockets.push(inviteeSocket);

    assert.equal(
      socketHasRoom(io, inviteeSocket, userRoom(invitee.id)),
      true,
    );
    assert.equal(socketHasRoom(io, inviteeSocket, teamRoom(team.id)), false);
    assert.equal(
      socketHasRoom(
        io,
        inviteeSocket,
        conversationRoom(conversation.id),
      ),
      false,
    );

    const invitationCreatedEvent = waitForTeamCacheEvent(
      inviteeSocket,
      "team:invitation-changed",
    );
    const invitationResponse = await fetch(
      `${baseUrl}/api/teams/${team.id}/invitations`,
      {
        method: "POST",
        headers: authenticatedHeaders(admin.id),
        body: JSON.stringify({ inviteeId: invitee.id }),
      },
    );
    assert.equal(invitationResponse.status, 201);
    const invitation = await readJson<InvitationResponse>(
      invitationResponse,
    );
    assert.deepEqual(await invitationCreatedEvent, { teamId: team.id });

    assert.equal(socketHasRoom(io, inviteeSocket, teamRoom(team.id)), false);
    assert.deepEqual(
      await joinRoom(inviteeSocket, "team:join", { teamId: team.id }),
      { ok: false, message: "You are not a member of this team" },
    );
    assert.deepEqual(
      await joinRoom(inviteeSocket, "conversation:join", {
        conversationId: conversation.id,
      }),
      {
        ok: false,
        message: "You do not have access to this conversation",
      },
    );

    const invitationAcceptedEvent = waitForTeamCacheEvent(
      inviteeSocket,
      "team:invitation-changed",
    );
    const membershipChangedEvent = waitForTeamCacheEvent(
      inviteeSocket,
      "team:membership-changed",
    );
    const acceptResponse = await fetch(
      `${baseUrl}/api/team-invitations/${invitation.id}/accept`,
      {
        method: "PATCH",
        headers: authenticatedHeaders(invitee.id),
      },
    );
    assert.equal(acceptResponse.status, 200);
    const acceptedInvitation = await readJson<InvitationResponse>(
      acceptResponse,
    );
    assert.equal(acceptedInvitation.status, "ACCEPTED");
    assert.equal(acceptedInvitation.teamId, team.id);
    assert.deepEqual(await invitationAcceptedEvent, { teamId: team.id });
    assert.deepEqual(await membershipChangedEvent, { teamId: team.id });

    assert.equal(socketHasRoom(io, inviteeSocket, teamRoom(team.id)), true);
    assert.equal(
      socketHasRoom(
        io,
        inviteeSocket,
        conversationRoom(conversation.id),
      ),
      true,
    );

    const taskCreated = waitForTaskCreated(inviteeSocket);
    const taskResponse = await fetch(`${baseUrl}/api/tasks`, {
      method: "POST",
      headers: authenticatedHeaders(admin.id),
      body: JSON.stringify({
        title: "Visible after accepting",
        teamId: team.id,
      }),
    });
    assert.equal(taskResponse.status, 201);

    const taskEvent = await taskCreated;
    assert.equal(taskEvent.teamId, team.id);
    assert.equal(taskEvent.title, "Visible after accepting");
  } finally {
    for (const socket of sockets) {
      socket.close();
    }

    await new Promise<void>((resolve) => io.close(() => resolve()));
    app.set("io", null);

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
