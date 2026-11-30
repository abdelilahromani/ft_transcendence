import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import jwt from "jsonwebtoken";
import app from "../src/app";
import {
  ConversationType,
  GlobalRole,
} from "../src/generated/prisma/enums";
import { prisma } from "../src/utils/prisma";

const jwtSecret = process.env.JWT_SECRET ?? "test-jwt-secret";
process.env.JWT_SECRET = jwtSecret;

type ListedConversation = {
  id: string;
  type: "DIRECT" | "TEAM";
  unreadCount: number;
  members: Array<{
    userId: string;
    user: {
      id: string;
      username: string;
      avatarUrl: string | null;
    };
  }>;
  team: {
    id: string;
    name: string;
  } | null;
};

test("conversation list and read tracking cover direct and team chats", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const userIds: string[] = [];
  const conversationIds: string[] = [];
  let teamId: string | undefined;

  const server = createServer(app);
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", resolve),
  );

  const address = server.address();
  assert(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  async function listConversations(userId?: string) {
    const response = await fetch(`${baseUrl}/api/conversations`, {
      headers: userId
        ? {
            cookie: `token=${jwt.sign({ userId }, jwtSecret)}`,
          }
        : {},
    });
    const body = await response.json();

    return {
      status: response.status,
      body: body as { conversations?: ListedConversation[] },
    };
  }

  async function markRead(userId: string, conversationId: string, messageId: string) {
    return fetch(`${baseUrl}/api/conversations/${conversationId}/read`, {
      method: "POST",
      headers: {
        cookie: `token=${jwt.sign({ userId }, jwtSecret)}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ messageId }),
    });
  }

  try {
    const users = await Promise.all(
      ["conversation_admin", "conversation_peer", "conversation_outsider"].map(
        (label, index) =>
          prisma.user.create({
            data: {
              username: `${label}_${suffix}`,
              email: `${label}_${suffix}@test.local`,
              ...(label === "conversation_admin"
                ? { globalRole: GlobalRole.ADMIN }
                : {}),
              avatarUrl: index === 1
                ? `https://example.test/${suffix}/avatar.png`
                : null,
            },
            select: {
              id: true,
              username: true,
              avatarUrl: true,
            },
          }),
      ),
    );
    const [admin, peer, outsider] = users;
    userIds.push(...users.map((user) => user.id));

    const directConversation = await prisma.conversation.create({
      data: {
        type: ConversationType.DIRECT,
        directKey: [admin.id, peer.id].sort().join(":"),
        members: {
          create: [
            { userId: admin.id },
            { userId: peer.id },
          ],
        },
      },
      select: { id: true },
    });
    conversationIds.push(directConversation.id);

    const team = await prisma.team.create({
      data: {
        name: `Conversation team ${suffix}`,
        createdById: admin.id,
        adminId: admin.id,
        conversation: {
          create: {
            type: ConversationType.TEAM,
            name: `Conversation team ${suffix}`,
          },
        },
      },
      select: {
        id: true,
        name: true,
        conversation: {
          select: { id: true },
        },
      },
    });
    teamId = team.id;
    assert(team.conversation);
    conversationIds.push(team.conversation.id);

    assert.equal((await listConversations()).status, 401);

    const adminResponse = await listConversations(admin.id);
    assert.equal(adminResponse.status, 200);
    assert(adminResponse.body.conversations);
    assert.equal(adminResponse.body.conversations.length, 2);

    const listedDirect = adminResponse.body.conversations.find(
      (conversation) => conversation.id === directConversation.id,
    );
    assert(listedDirect);
    assert.equal(listedDirect.type, ConversationType.DIRECT);
    assert.equal(listedDirect.team, null);
    assert.deepEqual(
      new Set(listedDirect.members.map((member) => member.userId)),
      new Set([admin.id, peer.id]),
    );

    const listedPeer = listedDirect.members.find(
      (member) => member.userId === peer.id,
    );
    assert(listedPeer);
    assert.deepEqual(listedPeer.user, {
      id: peer.id,
      username: peer.username,
      avatarUrl: peer.avatarUrl,
    });
    assert.equal("email" in listedPeer.user, false);

    const listedTeam = adminResponse.body.conversations.find(
      (conversation) => conversation.id === team.conversation?.id,
    );
    assert(listedTeam);
    assert.equal(listedTeam.type, ConversationType.TEAM);
    assert.deepEqual(listedTeam.team, {
      id: team.id,
      name: team.name,
    });
    assert.deepEqual(listedTeam.members, []);

    await prisma.teamMember.create({
      data: { teamId: team.id, userId: peer.id },
    });
    const firstDirectMessage = await prisma.message.create({
      data: {
        conversationId: directConversation.id,
        senderId: peer.id,
        content: "First unread message",
      },
    });
    const secondDirectMessage = await prisma.message.create({
      data: {
        conversationId: directConversation.id,
        senderId: peer.id,
        content: "Second unread message",
      },
    });
    const teamMessage = await prisma.message.create({
      data: {
        conversationId: team.conversation.id,
        senderId: peer.id,
        content: "Team unread message",
      },
    });

    const unread = (await listConversations(admin.id)).body.conversations;
    assert.equal(unread?.find((item) => item.id === directConversation.id)?.unreadCount, 2);
    assert.equal(unread?.find((item) => item.id === team.conversation?.id)?.unreadCount, 1);
    assert.equal((await markRead(outsider.id, directConversation.id, firstDirectMessage.id)).status, 403);
    assert.equal((await markRead(admin.id, directConversation.id, randomUUID())).status, 404);
    assert.equal((await markRead(admin.id, directConversation.id, firstDirectMessage.id)).status, 204);
    assert.equal((await listConversations(admin.id)).body.conversations?.find(
      (item) => item.id === directConversation.id,
    )?.unreadCount, 1);
    assert.equal((await markRead(admin.id, directConversation.id, secondDirectMessage.id)).status, 204);
    assert.equal((await markRead(admin.id, directConversation.id, firstDirectMessage.id)).status, 204);
    assert.equal((await markRead(admin.id, team.conversation.id, teamMessage.id)).status, 204);
    const allRead = (await listConversations(admin.id)).body.conversations;
    assert.equal(allRead?.find((item) => item.id === directConversation.id)?.unreadCount, 0);
    assert.equal(allRead?.find((item) => item.id === team.conversation?.id)?.unreadCount, 0);
    assert.deepEqual(allRead?.find((item) => item.id === team.conversation?.id)?.members, []);
    await prisma.message.create({
      data: {
        conversationId: directConversation.id,
        senderId: peer.id,
        content: "New after reading",
      },
    });
    assert.equal((await listConversations(admin.id)).body.conversations?.find(
      (item) => item.id === directConversation.id,
    )?.unreadCount, 1);

    const outsiderResponse = await listConversations(outsider.id);
    assert.equal(outsiderResponse.status, 200);
    assert.deepEqual(outsiderResponse.body.conversations, []);
  } finally {
    if (conversationIds.length > 0) {
      await prisma.conversation.deleteMany({
        where: { id: { in: conversationIds } },
      });
    }

    if (teamId) {
      await prisma.team.deleteMany({ where: { id: teamId } });
    }

    if (userIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: userIds } },
      });
    }

    await prisma.$disconnect();
    await new Promise<void>((resolve, reject) => {
      server.close((error) =>
        error ? reject(error) : resolve(),
      );
    });
  }
});
