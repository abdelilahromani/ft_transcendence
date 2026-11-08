import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import jwt from "jsonwebtoken";
import app from "../src/app";
import {
  ConversationType,
  TeamRole,
} from "../src/generated/prisma/enums";
import { prisma } from "../src/utils/prisma";

const jwtSecret = process.env.JWT_SECRET ?? "test-jwt-secret";
process.env.JWT_SECRET = jwtSecret;

type ListedConversation = {
  id: string;
  type: "DIRECT" | "TEAM";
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

test("conversation list includes direct participants and team identity", async () => {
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

  try {
    const users = await Promise.all(
      ["conversation_owner", "conversation_peer", "conversation_outsider"].map(
        (label, index) =>
          prisma.user.create({
            data: {
              username: `${label}_${suffix}`,
              email: `${label}_${suffix}@test.local`,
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
    const [owner, peer, outsider] = users;
    userIds.push(...users.map((user) => user.id));

    const directConversation = await prisma.conversation.create({
      data: {
        type: ConversationType.DIRECT,
        directKey: [owner.id, peer.id].sort().join(":"),
        members: {
          create: [
            { userId: owner.id },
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
        createdById: owner.id,
        members: {
          create: [
            { userId: owner.id, role: TeamRole.OWNER },
          ],
        },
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

    const ownerResponse = await listConversations(owner.id);
    assert.equal(ownerResponse.status, 200);
    assert(ownerResponse.body.conversations);
    assert.equal(ownerResponse.body.conversations.length, 2);

    const listedDirect = ownerResponse.body.conversations.find(
      (conversation) => conversation.id === directConversation.id,
    );
    assert(listedDirect);
    assert.equal(listedDirect.type, ConversationType.DIRECT);
    assert.equal(listedDirect.team, null);
    assert.deepEqual(
      new Set(listedDirect.members.map((member) => member.userId)),
      new Set([owner.id, peer.id]),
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

    const listedTeam = ownerResponse.body.conversations.find(
      (conversation) => conversation.id === team.conversation?.id,
    );
    assert(listedTeam);
    assert.equal(listedTeam.type, ConversationType.TEAM);
    assert.deepEqual(listedTeam.team, {
      id: team.id,
      name: team.name,
    });
    assert.deepEqual(listedTeam.members, []);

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
