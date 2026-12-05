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
import { prisma } from "../src/utils/prisma";

const jwtSecret = "admin-access-request-lifecycle-test-secret";
process.env.JWT_SECRET = jwtSecret;

test("Admin access requests enforce permissions through the full lifecycle", async () => {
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

  async function createUser(label: string, globalRole: GlobalRole) {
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

  async function api(
    path: string,
    options: {
      userId?: string;
      method?: "GET" | "POST" | "PATCH";
      body?: object;
    } = {},
  ) {
    const token = options.userId
      ? jwt.sign({ userId: options.userId }, jwtSecret, { expiresIn: "5m" })
      : undefined;
    const hasBody = options.body !== undefined;
    const response = await fetch(
      `${baseUrl}/api/admin-access-requests${path}`,
      {
        method: options.method ?? "GET",
        headers: {
          ...(token ? { cookie: `token=${token}` } : {}),
          ...(hasBody ? { "content-type": "application/json" } : {}),
        },
        body: hasBody ? JSON.stringify(options.body) : undefined,
      },
    );
    const text = await response.text();

    return {
      status: response.status,
      body: text ? JSON.parse(text) : undefined,
    };
  }

  try {
    const reviewer = await createUser("lifecycle_admin", GlobalRole.SUPER_ADMIN);
    const requester = await createUser("lifecycle_user", GlobalRole.USER);
    const otherUser = await createUser("lifecycle_other", GlobalRole.USER);

    const unauthenticated = await api("", {
      method: "POST",
      body: { reason: "Unauthenticated request" },
    });
    assert.equal(unauthenticated.status, 401);

    const created = await api("", {
      userId: requester.id,
      method: "POST",
      body: { reason: "Need access to administer platform users" },
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.request.requesterId, requester.id);
    assert.equal(created.body.request.status, AdminAccessRequestStatus.PENDING);
    assert.equal("adminIds" in created.body.request, false);
    assert.ok(socketEvents.some(({ room, event }) =>
      room === `user:${reviewer.id}` && event === "admin-access-request:changed"
    ));
    const firstRequestId = created.body.request.id as string;

    const duplicate = await api("", {
      userId: requester.id,
      method: "POST",
      body: { reason: "A duplicate pending request" },
    });
    assert.equal(duplicate.status, 409);

    const currentPending = await api("/me", { userId: requester.id });
    assert.equal(currentPending.status, 200);
    assert.equal(currentPending.body.request.id, firstRequestId);
    assert.equal(
      currentPending.body.request.status,
      AdminAccessRequestStatus.PENDING,
    );

    assert.equal((await api("", { userId: requester.id })).status, 403);
    assert.equal((await api("", { userId: otherUser.id })).status, 403);
    assert.equal(
      (
        await api(`/${firstRequestId}/approve`, {
          userId: requester.id,
          method: "PATCH",
          body: {},
        })
      ).status,
      403,
    );

    const pendingQueue = await api("?status=PENDING", {
      userId: reviewer.id,
    });
    assert.equal(pendingQueue.status, 200);
    assert.equal(
      pendingQueue.body.requests.some(
        (request: { id: string }) => request.id === firstRequestId,
      ),
      true,
    );

    socketEvents.length = 0;
    const rejected = await api(`/${firstRequestId}/reject`, {
      userId: reviewer.id,
      method: "PATCH",
      body: { reviewNote: "More justification is required" },
    });
    assert.equal(rejected.status, 200);
    assert.equal(
      rejected.body.request.status,
      AdminAccessRequestStatus.REJECTED,
    );
    assert.equal(rejected.body.request.reviewedById, reviewer.id);
    assert.ok(socketEvents.some(({ room, event }) =>
      room === `user:${reviewer.id}` && event === "admin-access-request:changed"
    ));
    assert.equal(
      rejected.body.request.reviewNote,
      "More justification is required",
    );

    const requesterAfterRejection = await prisma.user.findUniqueOrThrow({
      where: { id: requester.id },
      select: { globalRole: true },
    });
    assert.equal(requesterAfterRejection.globalRole, GlobalRole.USER);

    const currentRejected = await api("/me", { userId: requester.id });
    assert.equal(currentRejected.status, 200);
    assert.equal(currentRejected.body.request.id, firstRequestId);
    assert.equal(
      currentRejected.body.request.status,
      AdminAccessRequestStatus.REJECTED,
    );

    const resubmitted = await api("", {
      userId: requester.id,
      method: "POST",
      body: { reason: "Resubmitting with the required justification" },
    });
    assert.equal(resubmitted.status, 201);
    assert.equal(
      resubmitted.body.request.status,
      AdminAccessRequestStatus.PENDING,
    );
    const secondRequestId = resubmitted.body.request.id as string;
    assert.notEqual(secondRequestId, firstRequestId);

    socketEvents.length = 0;
    const approved = await api(`/${secondRequestId}/approve`, {
      userId: reviewer.id,
      method: "PATCH",
      body: { reviewNote: "Approved after the second review" },
    });
    assert.equal(approved.status, 200);
    assert.ok(socketEvents.some(({ room, event }) =>
      room === `user:${reviewer.id}` && event === "admin-access-request:changed"
    ));
    assert.equal(
      approved.body.request.status,
      AdminAccessRequestStatus.APPROVED,
    );
    assert.equal(approved.body.request.requester.globalRole, GlobalRole.ADMIN);

    const [storedRequester, storedRequest] = await prisma.$transaction([
      prisma.user.findUniqueOrThrow({
        where: { id: requester.id },
        select: { globalRole: true },
      }),
      prisma.adminAccessRequest.findUniqueOrThrow({
        where: { id: secondRequestId },
        select: { status: true, reviewedById: true, reviewedAt: true },
      }),
    ]);
    assert.equal(storedRequester.globalRole, GlobalRole.ADMIN);
    assert.equal(storedRequest.status, AdminAccessRequestStatus.APPROVED);
    assert.equal(storedRequest.reviewedById, reviewer.id);
    assert.ok(storedRequest.reviewedAt);

    const currentApproved = await api("/me", { userId: requester.id });
    assert.equal(currentApproved.status, 200);
    assert.equal(currentApproved.body.request.id, secondRequestId);
    assert.equal(
      currentApproved.body.request.status,
      AdminAccessRequestStatus.APPROVED,
    );

    const requestAsAdmin = await api("", {
      userId: requester.id,
      method: "POST",
      body: { reason: "An Admin cannot request Admin access again" },
    });
    assert.equal(requestAsAdmin.status, 403);

    for (const action of ["approve", "reject"] as const) {
      const replay = await api(`/${secondRequestId}/${action}`, {
        userId: reviewer.id,
        method: "PATCH",
        body: {},
      });
      assert.equal(replay.status, 409);
    }
    assert.equal(
      (
        await api("/me/cancel", {
          userId: requester.id,
          method: "PATCH",
          body: { requestId: secondRequestId },
        })
      ).status,
      409,
    );

    assert.equal(
      await prisma.adminAccessRequest.count({
        where: { requesterId: requester.id },
      }),
      2,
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
