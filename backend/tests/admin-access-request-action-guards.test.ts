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

const jwtSecret = "admin-access-request-action-guards-test-secret";
process.env.JWT_SECRET = jwtSecret;

test("duplicate and already-reviewed Admin request actions are rejected", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const userIds: string[] = [];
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

  function authHeaders(userId?: string): Record<string, string> {
    return userId
      ? {
          cookie: `token=${jwt.sign({ userId }, jwtSecret, {
            expiresIn: "5m",
          })}`,
        }
      : {};
  }

  async function submit(userId?: string, body: object = {}) {
    const response = await fetch(`${baseUrl}/api/admin-access-requests`, {
      method: "POST",
      headers: {
        ...authHeaders(userId),
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const text = await response.text();
    return {
      status: response.status,
      body: text ? JSON.parse(text) : undefined,
    };
  }

  async function review(
    action: "approve" | "reject",
    requestId: string,
    adminId: string,
  ) {
    const response = await fetch(
      `${baseUrl}/api/admin-access-requests/${requestId}/${action}`,
      {
        method: "PATCH",
        headers: {
          ...authHeaders(adminId),
          "content-type": "application/json",
        },
        body: JSON.stringify({}),
      },
    );
    return response.status;
  }

  async function cancel(userId: string, requestId: string) {
    const response = await fetch(
      `${baseUrl}/api/admin-access-requests/me/cancel`,
      {
        method: "PATCH",
        headers: { ...authHeaders(userId), "content-type": "application/json" },
        body: JSON.stringify({ requestId }),
      },
    );
    return response.status;
  }

  try {
    const admin = await createUser("guard_admin", GlobalRole.SUPER_ADMIN);
    const duplicateUser = await createUser("guard_duplicate");
    const concurrentUser = await createUser("guard_concurrent");
    const approvedUser = await createUser("guard_approved");
    const rejectedUser = await createUser("guard_rejected");
    const cancelledUser = await createUser("guard_cancelled");

    assert.equal((await submit()).status, 401);
    assert.equal(
      (await submit(admin.id, { reason: "Admin cannot request access" }))
        .status,
      403,
    );
    for (const invalidBody of [
      {},
      { reason: "" },
      { reason: "   " },
      { reason: "Valid", unexpected: true },
    ]) {
      assert.equal((await submit(duplicateUser.id, invalidBody)).status, 400);
    }

    const created = await submit(duplicateUser.id, {
      reason: "First pending request",
    });
    assert.equal(created.status, 201);
    const duplicate = await submit(duplicateUser.id, {
      reason: "Second pending request",
    });
    assert.equal(duplicate.status, 409);
    assert.equal(
      await prisma.adminAccessRequest.count({
        where: {
          requesterId: duplicateUser.id,
          status: AdminAccessRequestStatus.PENDING,
        },
      }),
      1,
    );

    const concurrentCreates = await Promise.all([
      submit(concurrentUser.id, { reason: "Concurrent request one" }),
      submit(concurrentUser.id, { reason: "Concurrent request two" }),
    ]);
    assert.deepEqual(
      concurrentCreates.map((result) => result.status).sort(),
      [201, 409],
    );

    const approvedRequest = await createAdminAccessRequestService(
      approvedUser.id,
      { reason: "Approved terminal request" },
    );
    assert.equal(await review("approve", approvedRequest.id, admin.id), 200);

    const rejectedRequest = await createAdminAccessRequestService(
      rejectedUser.id,
      { reason: "Rejected terminal request" },
    );
    assert.equal(await review("reject", rejectedRequest.id, admin.id), 200);

    const cancelledRequest = await createAdminAccessRequestService(
      cancelledUser.id,
      { reason: "Cancelled terminal request" },
    );
    assert.equal(await cancel(cancelledUser.id, cancelledRequest.id), 200);

    const terminalCases = [
      {
        requestId: approvedRequest.id,
        requesterId: approvedUser.id,
        status: AdminAccessRequestStatus.APPROVED,
      },
      {
        requestId: rejectedRequest.id,
        requesterId: rejectedUser.id,
        status: AdminAccessRequestStatus.REJECTED,
      },
      {
        requestId: cancelledRequest.id,
        requesterId: cancelledUser.id,
        status: AdminAccessRequestStatus.CANCELLED,
      },
    ];

    for (const terminal of terminalCases) {
      assert.equal(await review("approve", terminal.requestId, admin.id), 409);
      assert.equal(await review("reject", terminal.requestId, admin.id), 409);
      assert.equal(await cancel(terminal.requesterId, terminal.requestId), 409);

      const unchanged = await prisma.adminAccessRequest.findUniqueOrThrow({
        where: { id: terminal.requestId },
        select: { status: true },
      });
      assert.equal(unchanged.status, terminal.status);
    }
  } finally {
    if (userIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await prisma.$disconnect();
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
