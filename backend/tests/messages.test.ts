import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import jwt from "jsonwebtoken";
import app from "../src/app";
import { ConversationType, TeamRole } from "../src/generated/prisma/enums";
import { prisma } from "../src/utils/prisma";

const jwtSecret = process.env.JWT_SECRET ?? "test-jwt-secret";
process.env.JWT_SECRET = jwtSecret;

test("message API enforces conversation access", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const userIds: string[] = [];
  const conversationIds: string[] = [];
  let teamId: string | undefined;

  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

  const address = server.address();
  assert(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  async function request(
    method: string,
    path: string,
    userId?: string,
    body?: object,
  ) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(userId
          ? {
              cookie: `token=${jwt.sign({ userId }, jwtSecret)}`,
            }
          : {}),
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    const text = await response.text();
    return {
      status: response.status,
      body: text ? JSON.parse(text) : undefined,
    };
  }

  try {
    const users = await Promise.all(
      ["sender", "recipient", "outsider"].map((label) =>
        prisma.user.create({
          data: {
            username: `${label}_${suffix}`,
            email: `${label}_${suffix}@test.local`,
          },
          select: { id: true },
        }),
      ),
    );
    const [sender, recipient, outsider] = users;
    userIds.push(...users.map((user) => user.id));

    const directConversation = await prisma.conversation.create({
      data: {
        type: ConversationType.DIRECT,
        members: {
          create: [{ userId: sender.id }, { userId: recipient.id }],
        },
      },
      select: { id: true },
    });
    conversationIds.push(directConversation.id);

    const messagesPath =
      `/api/conversations/${directConversation.id}/messages`;

    assert.equal((await request("GET", messagesPath)).status, 401);
    assert.equal(
      (await request("GET", "/api/conversations/not-a-uuid/messages", sender.id))
        .status,
      400,
    );
    assert.equal(
      (await request(
        "GET",
        `/api/conversations/${randomUUID()}/messages`,
        sender.id,
      )).status,
      404,
    );
    assert.equal(
      (await request("GET", messagesPath, outsider.id)).status,
      403,
    );
    assert.equal(
      (await request("POST", messagesPath, sender.id, { content: "   " }))
        .status,
      400,
    );
    assert.equal(
      (await request("POST", messagesPath, outsider.id, {
        content: "Forbidden message",
      })).status,
      403,
    );

    const firstMessage = await request("POST", messagesPath, sender.id, {
      content: "  Hello from the sender  ",
    });
    assert.equal(firstMessage.status, 201);
    assert.equal(firstMessage.body.content, "Hello from the sender");
    assert.equal(firstMessage.body.sender.id, sender.id);

    const secondMessage = await request("POST", messagesPath, recipient.id, {
      content: "Hello back",
    });
    assert.equal(secondMessage.status, 201);

    const listedMessages = await request("GET", messagesPath, sender.id);
    assert.equal(listedMessages.status, 200);
    assert.equal(listedMessages.body.messages.length, 2);
    assert.equal(listedMessages.body.messages[0].id, firstMessage.body.id);
    assert.equal(listedMessages.body.messages[1].id, secondMessage.body.id);
    assert.equal(listedMessages.body.nextCursor, null);

    assert.equal(
      (await request("GET", `${messagesPath}?limit=0`, sender.id)).status,
      400,
    );
    assert.equal(
      (await request("GET", `${messagesPath}?limit=101`, sender.id)).status,
      400,
    );
    assert.equal(
      (await request("GET", `${messagesPath}?cursor=invalid`, sender.id))
        .status,
      400,
    );
    assert.equal(
      (await request(
        "GET",
        `${messagesPath}?cursor=${randomUUID()}`,
        sender.id,
      )).status,
      400,
    );

    const paginationConversation = await prisma.conversation.create({
      data: {
        type: ConversationType.DIRECT,
        members: {
          create: [{ userId: sender.id }, { userId: recipient.id }],
        },
        messages: {
          create: Array.from({ length: 5 }, (_, index) => ({
            content: `History message ${index + 1}`,
            senderId: sender.id,
            createdAt: new Date(Date.UTC(2026, 0, index + 1)),
          })),
        },
      },
      select: { id: true },
    });
    conversationIds.push(paginationConversation.id);

    const paginationPath =
      `/api/conversations/${paginationConversation.id}/messages`;
    assert.equal(
      (await request(
        "GET",
        `${paginationPath}?cursor=${firstMessage.body.id}`,
        sender.id,
      )).status,
      400,
    );

    const newestPage = await request(
      "GET",
      `${paginationPath}?limit=2`,
      sender.id,
    );

    assert.equal(newestPage.status, 200);
    assert.deepEqual(
      newestPage.body.messages.map((message: { content: string }) =>
        message.content
      ),
      ["History message 4", "History message 5"],
    );
    assert.equal(typeof newestPage.body.nextCursor, "string");

    const middlePage = await request(
      "GET",
      `${paginationPath}?limit=2&cursor=${newestPage.body.nextCursor}`,
      sender.id,
    );

    assert.equal(middlePage.status, 200);
    assert.deepEqual(
      middlePage.body.messages.map((message: { content: string }) =>
        message.content
      ),
      ["History message 2", "History message 3"],
    );
    assert.equal(typeof middlePage.body.nextCursor, "string");

    const oldestPage = await request(
      "GET",
      `${paginationPath}?limit=2&cursor=${middlePage.body.nextCursor}`,
      sender.id,
    );

    assert.equal(oldestPage.status, 200);
    assert.deepEqual(
      oldestPage.body.messages.map((message: { content: string }) =>
        message.content
      ),
      ["History message 1"],
    );
    assert.equal(oldestPage.body.nextCursor, null);

    const team = await prisma.team.create({
      data: {
        name: `Message test ${suffix}`,
        createdById: sender.id,
        adminId: sender.id,
        members: {
          create: [
            { userId: sender.id, role: TeamRole.MANAGER },
            { userId: recipient.id, role: TeamRole.MEMBER },
          ],
        },
        conversation: {
          create: {
            type: ConversationType.TEAM,
            name: `Message test ${suffix}`,
          },
        },
      },
      select: {
        id: true,
        conversation: { select: { id: true } },
      },
    });
    teamId = team.id;
    assert(team.conversation);
    conversationIds.push(team.conversation.id);

    const teamMessagesPath =
      `/api/conversations/${team.conversation.id}/messages`;
    assert.equal(
      (await request("POST", teamMessagesPath, recipient.id, {
        content: "Team message",
      })).status,
      201,
    );
    assert.equal(
      (await request("GET", teamMessagesPath, outsider.id)).status,
      403,
    );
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
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }

    await prisma.$disconnect();
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
