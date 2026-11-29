import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import {
  io as createSocketClient,
  type Socket,
} from "socket.io-client";
import { GlobalRole, RequestStatus } from "../src/generated/prisma/enums";
import { prisma } from "../src/utils/prisma";

const baseUrl = process.env.NGINX_BASE_URL ?? "http://127.0.0.1:8080";

type ApiResult = {
  status: number;
  body: any;
  cookie: string | undefined;
};

async function apiRequest(
  path: string,
  options: {
    method?: string;
    cookie?: string;
    body?: object;
  } = {},
): Promise<ApiResult> {
  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? "GET",
    headers: {
      ...(options.cookie ? { cookie: options.cookie } : {}),
      ...(options.body ? { "content-type": "application/json" } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const text = await response.text();

  return {
    status: response.status,
    body: text ? JSON.parse(text) : undefined,
    cookie: response.headers.get("set-cookie")?.split(";", 1)[0],
  };
}

function createClient(cookie: string) {
  return createSocketClient(baseUrl, {
    autoConnect: false,
    transports: ["websocket"],
    forceNew: true,
    reconnection: false,
    rejectUnauthorized: false,
    extraHeaders: { cookie },
  });
}

function connectSocket(socket: Socket) {
  return new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error("Timed out connecting through Nginx"));
    }, 3_000);

    const cleanup = () => {
      clearTimeout(timeout);
      socket.off("connect", handleConnect);
      socket.off("connect_error", handleError);
    };
    const handleConnect = () => {
      cleanup();
      resolve();
    };
    const handleError = (error: Error) => {
      cleanup();
      reject(error);
    };

    socket.once("connect", handleConnect);
    socket.once("connect_error", handleError);
    socket.connect();
  });
}

function waitForEvent<T>(
  socket: Socket,
  event: string,
  matches: (payload: T) => boolean = () => true,
) {
  return new Promise<T>((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.off(event, handleEvent);
      reject(new Error(`Timed out waiting for ${event}`));
    }, 3_000);

    const handleEvent = (payload: T) => {
      if (!matches(payload)) {
        return;
      }

      clearTimeout(timeout);
      socket.off(event, handleEvent);
      resolve(payload);
    };

    socket.on(event, handleEvent);
  });
}

function waitForDisconnect(socket: Socket) {
  return new Promise<string>((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error("Timed out waiting for logout disconnection"));
    }, 3_000);

    socket.once("disconnect", (reason) => {
      clearTimeout(timeout);
      resolve(reason);
    });
  });
}

function joinTeamRoom(socket: Socket, teamId: string) {
  return new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error("Timed out joining the team room"));
    }, 3_000);

    socket.emit(
      "team:join",
      { teamId },
      (response: { ok: boolean; message?: string }) => {
        clearTimeout(timeout);

        if (!response.ok) {
          reject(new Error(response.message ?? "Unable to join team room"));
          return;
        }

        resolve();
      },
    );
  });
}

test(
  "Docker/Nginx stack supports real-time backend flows",
  { skip: process.env.NGINX_E2E !== "1" },
  async () => {
    const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
    const password = "testing123";
    const users = [
      {
        username: `nginx_admin_${suffix}`,
        email: `nginx_admin_${suffix}@test.local`,
      },
      {
        username: `nginx_member_${suffix}`,
        email: `nginx_member_${suffix}@test.local`,
      },
      {
        username: `nginx_outsider_${suffix}`,
        email: `nginx_outsider_${suffix}@test.local`,
      },
    ];
    const userIds: string[] = [];
    const sockets: Socket[] = [];
    let conversationId: string | undefined;
    let teamId: string | undefined;

    try {
      const registered = await Promise.all(
        users.map((user) =>
          apiRequest("/api/auth/register", {
            method: "POST",
            body: { ...user, password, globalRole: GlobalRole.USER },
          })
        ),
      );

      for (const response of registered) {
        assert.equal(response.status, 201);
        userIds.push(response.body.id);
      }

      await prisma.user.updateMany({
        where: { id: { in: userIds } },
        data: { emailVerifiedAt: new Date() },
      });

      const [adminId, memberId] = userIds;
      await prisma.user.update({
        where: { id: adminId },
        data: { globalRole: GlobalRole.ADMIN },
      });
      const loggedIn = await Promise.all(
        users.map((user) =>
          apiRequest("/api/auth/login", {
            method: "POST",
            body: { email: user.email, password },
          })
        ),
      );

      for (const response of loggedIn) {
        assert.equal(response.status, 200);
        assert(response.cookie);
      }

      const [adminCookie, memberCookie, outsiderCookie] = loggedIn.map(
        (response) => response.cookie!,
      );

      await prisma.friendship.create({
        data: {
          requestorId: adminId,
          receiverId: memberId,
          status: RequestStatus.ACCEPTED,
        },
      });

      const memberSocket = createClient(memberCookie);
      const outsiderSocket = createClient(outsiderCookie);
      sockets.push(memberSocket, outsiderSocket);

      const memberSnapshot = waitForEvent<{ onlineUserIds: string[] }>(
        memberSocket,
        "presence:snapshot",
      );
      await connectSocket(memberSocket);
      assert.deepEqual((await memberSnapshot).onlineUserIds, []);

      const outsiderSnapshot = waitForEvent<{ onlineUserIds: string[] }>(
        outsiderSocket,
        "presence:snapshot",
      );
      await connectSocket(outsiderSocket);
      assert.deepEqual((await outsiderSnapshot).onlineUserIds, []);

      let outsiderPresenceEvents = 0;
      let outsiderConversationEvents = 0;
      let outsiderMessageEvents = 0;
      let outsiderTaskEvents = 0;
      outsiderSocket.on("presence:changed", () => outsiderPresenceEvents++);
      outsiderSocket.on(
        "conversation:created",
        () => outsiderConversationEvents++,
      );
      outsiderSocket.on("message:created", () => outsiderMessageEvents++);
      outsiderSocket.on("task:created", () => outsiderTaskEvents++);

      const adminSocket = createClient(adminCookie);
      sockets.push(adminSocket);
      const adminSnapshot = waitForEvent<{ onlineUserIds: string[] }>(
        adminSocket,
        "presence:snapshot",
      );
      const adminOnline = waitForEvent<{ userId: string; status: string }>(
        memberSocket,
        "presence:changed",
        (payload) =>
          payload.userId === adminId && payload.status === "online",
      );
      await connectSocket(adminSocket);
      assert.deepEqual((await adminSnapshot).onlineUserIds, [memberId]);
      await adminOnline;

      const adminConversation = waitForEvent<{ id: string }>(
        adminSocket,
        "conversation:created",
      );
      const memberConversation = waitForEvent<{ id: string }>(
        memberSocket,
        "conversation:created",
      );
      const conversationResponse = await apiRequest(
        "/api/conversations/direct",
        {
          method: "POST",
          cookie: adminCookie,
          body: { recipientId: memberId },
        },
      );
      assert.equal(conversationResponse.status, 201);
      conversationId = conversationResponse.body.id;
      assert.equal((await adminConversation).id, conversationId);
      assert.equal((await memberConversation).id, conversationId);

      const firstMessage = waitForEvent<{ id: string; content: string }>(
        memberSocket,
        "message:created",
      );
      const firstMessageResponse = await apiRequest(
        `/api/conversations/${conversationId}/messages`,
        {
          method: "POST",
          cookie: adminCookie,
          body: { content: "Message through Nginx" },
        },
      );
      assert.equal(firstMessageResponse.status, 201);
      assert.equal((await firstMessage).id, firstMessageResponse.body.id);

      const historyResponse = await apiRequest(
        `/api/conversations/${conversationId}/messages?limit=10`,
        { cookie: memberCookie },
      );
      assert.equal(historyResponse.status, 200);
      assert.equal(historyResponse.body.messages.length, 1);
      assert.equal(
        historyResponse.body.messages[0].content,
        "Message through Nginx",
      );

      memberSocket.close();
      const reconnectedMember = createClient(memberCookie);
      sockets.push(reconnectedMember);
      const reconnectSnapshot = waitForEvent<{ onlineUserIds: string[] }>(
        reconnectedMember,
        "presence:snapshot",
      );
      await connectSocket(reconnectedMember);
      await reconnectSnapshot;
      await delay(150);

      const restoredRoomMessage = waitForEvent<{ content: string }>(
        reconnectedMember,
        "message:created",
        (payload) => payload.content === "Message after reconnect",
      );
      const reconnectMessageResponse = await apiRequest(
        `/api/conversations/${conversationId}/messages`,
        {
          method: "POST",
          cookie: adminCookie,
          body: { content: "Message after reconnect" },
        },
      );
      assert.equal(reconnectMessageResponse.status, 201);
      await restoredRoomMessage;

      const teamResponse = await apiRequest("/api/teams", {
        method: "POST",
        cookie: adminCookie,
        body: { name: `Nginx team ${suffix}` },
      });
      assert.equal(teamResponse.status, 201);
      const createdTeamId = teamResponse.body.id as string;
      teamId = createdTeamId;
      await joinTeamRoom(adminSocket, createdTeamId);

      const invitationResponse = await apiRequest(
        `/api/teams/${createdTeamId}/invitations`,
        {
          method: "POST",
          cookie: adminCookie,
          body: { inviteeId: userIds[1] },
        },
      );
      assert.equal(invitationResponse.status, 201);

      const acceptanceResponse = await apiRequest(
        `/api/team-invitations/${invitationResponse.body.id}/accept`,
        {
          method: "PATCH",
          cookie: memberCookie,
        },
      );
      assert.equal(acceptanceResponse.status, 200);

      const adminTask = waitForEvent<{ id: string }>(
        adminSocket,
        "task:created",
      );
      const memberTask = waitForEvent<{ id: string }>(
        reconnectedMember,
        "task:created",
      );
      const taskResponse = await apiRequest("/api/tasks", {
        method: "POST",
        cookie: adminCookie,
        body: {
          title: "Nginx real-time task",
          teamId: createdTeamId,
        },
      });
      assert.equal(taskResponse.status, 201);
      assert.equal((await adminTask).id, taskResponse.body.task.id);
      assert.equal((await memberTask).id, taskResponse.body.task.id);

      const secondMemberSocket = createClient(memberCookie);
      sockets.push(secondMemberSocket);
      const secondSnapshot = waitForEvent<{ onlineUserIds: string[] }>(
        secondMemberSocket,
        "presence:snapshot",
      );
      await connectSocket(secondMemberSocket);
      await secondSnapshot;

      const memberOffline = waitForEvent<{ userId: string; status: string }>(
        adminSocket,
        "presence:changed",
        (payload) =>
          payload.userId === memberId && payload.status === "offline",
      );
      const firstDisconnected = waitForDisconnect(reconnectedMember);
      const secondDisconnected = waitForDisconnect(secondMemberSocket);
      const logoutResponse = await apiRequest("/api/auth/logout", {
        method: "POST",
        cookie: memberCookie,
      });
      assert.equal(logoutResponse.status, 204);
      assert.equal(await firstDisconnected, "io server disconnect");
      assert.equal(await secondDisconnected, "io server disconnect");
      await memberOffline;

      await delay(150);
      assert.equal(outsiderPresenceEvents, 0);
      assert.equal(outsiderConversationEvents, 0);
      assert.equal(outsiderMessageEvents, 0);
      assert.equal(outsiderTaskEvents, 0);
    } finally {
      for (const socket of sockets) {
        socket.close();
      }

      if (teamId) {
        await prisma.team.deleteMany({ where: { id: teamId } });
      }

      if (conversationId) {
        await prisma.conversation.deleteMany({
          where: { id: conversationId },
        });
      }

      if (userIds.length > 0) {
        await prisma.friendship.deleteMany({
          where: {
            OR: [
              { requestorId: { in: userIds } },
              { receiverId: { in: userIds } },
            ],
          },
        });
        await prisma.user.deleteMany({
          where: { id: { in: userIds } },
        });
      }

      await prisma.$disconnect();
    }
  },
);
