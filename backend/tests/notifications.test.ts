import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import jwt from "jsonwebtoken";
import app from "../src/app";
import { prisma } from "../src/utils/prisma";

const jwtSecret = "notifications-test-secret";
process.env.JWT_SECRET = jwtSecret;

test("notification inbox paginates and only its recipient can mark an alert read", async () => {
  const suffix = randomUUID().slice(0, 8);
  const users = await Promise.all(
    ["recipient", "other"].map((name) =>
      prisma.user.create({
        data: {
          username: `${name}_${suffix}`,
          email: `${name}_${suffix}@test.local`,
        },
        select: { id: true },
      }),
    ),
  );
  const [recipient, other] = users;
  const server = createServer(app);

  try {
    await prisma.notification.createMany({
      data: Array.from({ length: 51 }, (_, index) => ({
        recipientId: recipient.id,
        actorId: other.id,
        eventType: "TEST_EVENT",
        title: `Alert ${index}`,
        body: "Test alert",
      })),
    });
    await prisma.notification.createMany({
      data: [
        "TEAM_INVITATION_CREATED",
        "ADMIN_ACCESS_REQUESTED",
        "ADMIN_ACCESS_CANCELED",
      ].map((eventType) => ({
        recipientId: recipient.id,
        actorId: other.id,
        eventType,
        title: "Old duplicate alert",
        body: "This action has a dedicated queue.",
      })),
    });
    const privateAlert = await prisma.notification.create({
      data: {
        recipientId: other.id,
        eventType: "PRIVATE_EVENT",
        title: "Other user's alert",
        body: "Private",
      },
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    assert(address && typeof address !== "string");
    const baseUrl = `http://127.0.0.1:${address.port}/api/notifications`;
    const cookie = (userId: string) =>
      `token=${jwt.sign({ userId }, jwtSecret)}`;

    assert.equal((await fetch(baseUrl)).status, 401);
    const firstResponse = await fetch(`${baseUrl}?page=1`, {
      headers: { cookie: cookie(recipient.id) },
    });
    assert.equal(firstResponse.status, 200);
    const first = await firstResponse.json();
    assert.equal(first.notifications.length, 50);
    assert.equal(first.unreadCount, 51);
    assert.equal(first.pagination.total, 51);
    assert.equal(first.pagination.totalPages, 2);
    assert.ok(first.notifications.every((alert: { recipientId: string }) =>
      alert.recipientId === recipient.id,
    ));

    const secondResponse = await fetch(`${baseUrl}?page=2`, {
      headers: { cookie: cookie(recipient.id) },
    });
    const second = await secondResponse.json();
    assert.equal(second.notifications.length, 1);
    assert.equal((await fetch(`${baseUrl}?page=0`, {
      headers: { cookie: cookie(recipient.id) },
    })).status, 400);

    const alertId = first.notifications[0].id as string;
    assert.equal((await fetch(`${baseUrl}/${alertId}/read`, {
      method: "PATCH",
      headers: { cookie: cookie(other.id) },
    })).status, 404);
    assert.equal((await fetch(`${baseUrl}/${privateAlert.id}/read`, {
      method: "PATCH",
      headers: { cookie: cookie(recipient.id) },
    })).status, 404);
    assert.equal((await fetch(`${baseUrl}/${alertId}/read`, {
      method: "PATCH",
      headers: { cookie: cookie(recipient.id) },
    })).status, 204);
    assert.equal((await fetch(`${baseUrl}/${alertId}/read`, {
      method: "PATCH",
      headers: { cookie: cookie(recipient.id) },
    })).status, 204);

    const refreshed = await fetch(baseUrl, {
      headers: { cookie: cookie(recipient.id) },
    });
    assert.equal((await refreshed.json()).unreadCount, 50);
  } finally {
    await prisma.user.deleteMany({
      where: { id: { in: users.map((user) => user.id) } },
    });
    if (server.listening) {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => error ? reject(error) : resolve()),
      );
    }
    await prisma.$disconnect();
  }
});
