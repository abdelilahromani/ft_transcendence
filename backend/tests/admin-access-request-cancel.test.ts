import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import jwt from "jsonwebtoken";
import app from "../src/app";
import {
  AdminAccessRequestStatus,
  GlobalRole,
} from "../src/generated/prisma/enums";
import { createAdminAccessRequestService } from "../src/services/admin-access-request.service";
import { prisma } from "../src/utils/prisma";

const jwtSecret = "admin-access-request-cancel-test-secret";
process.env.JWT_SECRET = jwtSecret;

test("a user can cancel only their own pending Admin access request", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const userIds: string[] = [];
  const socketEvents: { room: string; event: string }[] = [];
  app.set("io", {
    to: (room: string) => ({
      emit: (event: string) => socketEvents.push({ room, event }),
    }),
  });
  const server = createServer(app);

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  async function createUser(
    label: string,
    globalRole: GlobalRole = GlobalRole.USER,
  ) {
    const user = await prisma.user.create({
      data: {
        username: `${label}_${suffix}`,
        email: `${label}_${suffix}@test.local`,
        globalRole,
      },
      select: { id: true },
    });
    userIds.push(user.id);
    return user;
  }

  async function cancel(userId?: string, requestId?: string) {
    const token = userId
      ? jwt.sign({ userId }, jwtSecret, { expiresIn: "5m" })
      : undefined;
    const response = await fetch(
      `${baseUrl}/api/admin-access-requests/me/cancel`,
      {
        method: "PATCH",
        headers: {
          ...(token ? { cookie: `token=${token}` } : {}),
          "content-type": "application/json",
        },
        body: JSON.stringify({ requestId }),
      },
    );
    const text = await response.text();

    return {
      status: response.status,
      body: text ? JSON.parse(text) : undefined,
    };
  }

  try {
    const user = await createUser("cancel_request_user");
    const systemAdmin = await createUser("cancel_request_admin", GlobalRole.SUPER_ADMIN);
    const otherUser = await createUser("cancel_request_other");
    const emptyUser = await createUser("cancel_request_empty");
    const concurrentUser = await createUser("cancel_request_concurrent");

    assert.equal((await cancel()).status, 401);
    assert.equal((await cancel(emptyUser.id)).status, 400);
    assert.equal((await cancel(emptyUser.id, "wrong-id")).status, 400);
    assert.equal((await cancel(emptyUser.id, randomUUID())).status, 404);

    const ownRequest = await createAdminAccessRequestService(user.id, {
      reason: "Request that will be cancelled",
    });
    const otherRequest = await createAdminAccessRequestService(otherUser.id, {
      reason: "Another user's request",
    });

    assert.equal((await cancel(user.id, otherRequest.id)).status, 404);

    const cancelled = await cancel(user.id, ownRequest.id);
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.request.id, ownRequest.id);
    assert.equal(cancelled.body.request.requesterId, user.id);
    assert.equal(
      cancelled.body.request.status,
      AdminAccessRequestStatus.CANCELLED,
    );
    assert.equal(cancelled.body.request.reviewedById, null);
    assert.equal(cancelled.body.request.reviewedAt, null);
    assert.equal(cancelled.body.request.reviewNote, null);
    assert.equal("adminIds" in cancelled.body.request, false);
    assert.ok(socketEvents.some(({ room, event }) =>
      room === `user:${systemAdmin.id}` && event === "admin-access-request:changed"
    ));
    assert.equal(
      await prisma.notification.count({
        where: {
          recipientId: systemAdmin.id,
          eventType: { in: ["ADMIN_ACCESS_REQUESTED", "ADMIN_ACCESS_CANCELED"] },
        },
      }),
      0,
    );

    const storedUser = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { globalRole: true },
    });
    assert.equal(storedUser.globalRole, GlobalRole.USER);

    const untouchedOtherRequest =
      await prisma.adminAccessRequest.findUniqueOrThrow({
        where: { id: otherRequest.id },
        select: { status: true },
      });
    assert.equal(
      untouchedOtherRequest.status,
      AdminAccessRequestStatus.PENDING,
    );

    const repeated = await cancel(user.id, ownRequest.id);
    assert.equal(repeated.status, 409);

    const nextRequest = await createAdminAccessRequestService(user.id, {
      reason: "Request after cancellation",
    });
    assert.equal(nextRequest.status, AdminAccessRequestStatus.PENDING);

    assert.equal((await cancel(user.id, ownRequest.id)).status, 409);
    const untouchedNextRequest = await prisma.adminAccessRequest.findUniqueOrThrow({
      where: { id: nextRequest.id },
    });
    assert.equal(untouchedNextRequest.status, AdminAccessRequestStatus.PENDING);

    const concurrentRequest = await createAdminAccessRequestService(concurrentUser.id, {
      reason: "Concurrent cancellation request",
    });
    const concurrentResults = await Promise.all([
      cancel(concurrentUser.id, concurrentRequest.id),
      cancel(concurrentUser.id, concurrentRequest.id),
    ]);
    assert.deepEqual(
      concurrentResults.map((result) => result.status).sort(),
      [200, 409],
    );
    assert.equal(
      await prisma.adminAccessRequest.count({
        where: {
          requesterId: concurrentUser.id,
          status: AdminAccessRequestStatus.CANCELLED,
        },
      }),
      1,
    );
  } finally {
    app.set("io", undefined);
    if (userIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await prisma.$disconnect();
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
