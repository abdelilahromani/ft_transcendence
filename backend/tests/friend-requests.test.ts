
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import jwt from "jsonwebtoken";

import app from "../src/app";
import { prisma } from "../src/utils/prisma";

test("only the receiver sees pending friend requests", async () => {
  const suffix = randomUUID().slice(0, 8);
  const secret = process.env.JWT_SECRET!;
  const users = await Promise.all(
    ["sender", "receiver"].map((name) =>
      prisma.user.create({
        data: {
          username: `${name}_${suffix}`,
          email: `${name}_${suffix}@test.local`
        }
      })
    )
  );

  const [sender, receiver] = users;
  const server = createServer(app);

  try {
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", resolve);
    });

    const address = server.address();
    assert(address && typeof address !== "string");

    const baseUrl = `http://127.0.0.1:${address.port}`;

    const senderToken = jwt.sign(
      { userId: sender.id },
      secret
    );

    const receiverToken = jwt.sign(
      { userId: receiver.id },
      secret
    );

    // Send a friend request
    const created = await fetch(
      `${baseUrl}/api/friends/requests`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `token=${senderToken}`
        },
        body: JSON.stringify({
          receiverId: receiver.id
        })
      }
    );

    assert.equal(created.status, 201);

    const friendAlert = await prisma.notification.findFirst({
      where: {
        recipientId: receiver.id,
        actorId: sender.id,
        eventType: "FRIEND_REQUEST_CREATED",
      },
    });
    assert.equal(friendAlert?.targetPath, "/app/people");
    assert.equal(
      await prisma.notification.count({
        where: { recipientId: sender.id, eventType: "FRIEND_REQUEST_CREATED" },
      }),
      0,
    );

    // Receiver should see the request
    const response = await fetch(
      `${baseUrl}/api/friends/requests`,
      {
        headers: {
          Cookie: `token=${receiverToken}`
        }
      }
    );

    assert.equal(response.status, 200);

    const body = await response.json();

    assert.equal(body.requests.length, 1);
    assert.equal(body.requests[0].status, "WAITING");
    assert.equal(body.requests[0].requestor.id, sender.id);
    assert.equal(
      body.requests[0].requestor.username,
      sender.username
    );

    // Sender should not see outgoing requests
    const senderResponse = await fetch(
      `${baseUrl}/api/friends/requests`,
      {
        headers: {
          Cookie: `token=${senderToken}`
        }
      }
    );

    assert.equal(senderResponse.status, 200);
    assert.deepEqual(await senderResponse.json(), {
      requests: []
    });
  } finally {
    const userIds = users.map((user) => user.id);

    await prisma.friendship.deleteMany({
      where: {
        OR: [
          { requestorId: { in: userIds } },
          { receiverId: { in: userIds } }
        ]
      }
    });

    await prisma.user.deleteMany({
      where: { id: { in: userIds } }
    });

    if (server.listening) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) =>
          error ? reject(error) : resolve()
        );
      });
    }

    await prisma.$disconnect();
  }
});
