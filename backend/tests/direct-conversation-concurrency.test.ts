import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { createDirectConversationService } from "../src/services/conversation.service";
import { prisma } from "../src/utils/prisma";

test("concurrent direct-conversation requests create one conversation", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const users = await Promise.all(
    ["direct_conversation_a", "direct_conversation_b"].map((label) =>
      prisma.user.create({
        data: {
          username: `${label}_${suffix}`,
          email: `${label}_${suffix}@test.local`,
        },
        select: { id: true },
      }),
    ),
  );
  const [firstUser, secondUser] = users;
  const userIds = users.map((user) => user.id);
  const directKey = [...userIds].sort().join(":");

  try {
    const results = await Promise.all([
      createDirectConversationService(firstUser.id, {
        recipientId: secondUser.id,
      }),
      createDirectConversationService(secondUser.id, {
        recipientId: firstUser.id,
      }),
    ]);

    assert.equal(results[0].conversation.id, results[1].conversation.id);
    assert.deepEqual(
      results.map((result) => result.created).sort(),
      [false, true],
    );

    const conversations = await prisma.conversation.findMany({
      where: { directKey },
      select: {
        id: true,
        directKey: true,
        members: {
          select: { userId: true },
          orderBy: { userId: "asc" },
        },
      },
    });

    assert.equal(conversations.length, 1);
    assert.equal(conversations[0].directKey, directKey);
    assert.deepEqual(
      conversations[0].members.map((member) => member.userId),
      [...userIds].sort(),
    );
  } finally {
    await prisma.user.deleteMany({
      where: { id: { in: userIds } },
    });
    await prisma.$disconnect();
  }
});
