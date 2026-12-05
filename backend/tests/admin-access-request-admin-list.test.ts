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

const jwtSecret = "admin-access-request-list-test-secret";
process.env.JWT_SECRET = jwtSecret;

test("only System Admins can list and filter Admin access requests", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const userIds: string[] = [];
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
      select: { id: true, username: true, email: true },
    });
    userIds.push(user.id);
    return user;
  }

  async function list(userId?: string, query = "") {
    const token = userId
      ? jwt.sign({ userId }, jwtSecret, { expiresIn: "5m" })
      : undefined;
    const response = await fetch(
      `${baseUrl}/api/admin-access-requests${query}`,
      {
        headers: token ? { cookie: `token=${token}` } : undefined,
      },
    );
    const text = await response.text();

    return {
      status: response.status,
      body: text ? JSON.parse(text) : undefined,
    };
  }

  try {
    const admin = await createUser("list_admin", GlobalRole.SUPER_ADMIN);
    const teamAdmin = await createUser("list_team_admin", GlobalRole.ADMIN);
    const pendingUser = await createUser("list_pending", GlobalRole.USER);
    const rejectedUser = await createUser("list_rejected", GlobalRole.USER);
    const cancelledUser = await createUser("list_cancelled", GlobalRole.USER);
    const approvedUser = await createUser("list_approved", GlobalRole.USER);

    const pending = await createAdminAccessRequestService(pendingUser.id, {
      reason: "Needs billing administration access for the 100%_\\ project",
    });
    const rejected = await createAdminAccessRequestService(rejectedUser.id, {
      reason: "Needs moderation access",
    });
    const cancelled = await createAdminAccessRequestService(cancelledUser.id, {
      reason: "No longer needed",
    });
    const approved = await createAdminAccessRequestService(approvedUser.id, {
      reason: "Will administer platform users",
    });

    await prisma.adminAccessRequest.update({
      where: { id: rejected.id },
      data: {
        status: AdminAccessRequestStatus.REJECTED,
        reviewedById: admin.id,
        reviewedAt: new Date(),
        reviewNote: "Insufficient justification",
      },
    });
    await prisma.adminAccessRequest.update({
      where: { id: cancelled.id },
      data: { status: AdminAccessRequestStatus.CANCELLED },
    });
    await prisma.adminAccessRequest.update({
      where: { id: approved.id },
      data: {
        status: AdminAccessRequestStatus.APPROVED,
        reviewedById: admin.id,
        reviewedAt: new Date(),
        reviewNote: "Approved for testing",
      },
    });

    assert.equal((await list()).status, 401);
    for (const denied of [pendingUser, teamAdmin]) {
      assert.equal((await list(denied.id)).status, 403);
    }

    const all = await list(admin.id);
    assert.equal(all.status, 200);
    assert.equal(all.body.requests.length, 4);
    assert.deepEqual(all.body.pagination, {
      page: 1,
      limit: 20,
      total: 4,
      totalPages: 1,
    });
    assert.equal(
      all.body.requests.some(
        (request: { requester: object }) =>
          "passwordHash" in request.requester,
      ),
      false,
    );

    const pendingOnly = await list(admin.id, "?status=PENDING");
    assert.equal(pendingOnly.status, 200);
    assert.deepEqual(
      pendingOnly.body.requests.map((request: { id: string }) => request.id),
      [pending.id],
    );

    const exactQuery = `?requestId=${approved.id}&limit=1`;
    const exact = await list(admin.id, exactQuery);
    assert.equal(exact.status, 200);
    assert.equal(exact.body.requests.length, 1);
    assert.equal(exact.body.requests[0].id, approved.id);
    assert.equal(exact.body.requests[0].status, AdminAccessRequestStatus.APPROVED);
    assert.equal((await list(pendingUser.id, exactQuery)).status, 403);
    assert.equal((await list(admin.id, `${exactQuery}&status=PENDING`)).body.requests.length, 0);

    const reasonSearch = await list(admin.id, "?search=BILLING");
    assert.equal(reasonSearch.status, 200);
    assert.equal(reasonSearch.body.requests.length, 1);
    assert.equal(reasonSearch.body.requests[0].id, pending.id);

    for (const term of ["%", "100%_\\"]) {
      const literal = await list(admin.id, `?search=${encodeURIComponent(term)}`);
      assert.equal(literal.status, 200);
      assert.deepEqual(literal.body.requests.map(({ id }: { id: string }) => id), [pending.id]);
    }

    const usernameSearch = await list(
      admin.id,
      `?search=${encodeURIComponent(rejectedUser.username)}`,
    );
    assert.equal(usernameSearch.body.requests.length, 1);
    assert.equal(usernameSearch.body.requests[0].id, rejected.id);

    const emailSearch = await list(
      admin.id,
      `?search=${encodeURIComponent(cancelledUser.email)}`,
    );
    assert.equal(emailSearch.body.requests.length, 1);
    assert.equal(emailSearch.body.requests[0].id, cancelled.id);

    const paginated = await list(admin.id, "?page=2&limit=2");
    assert.equal(paginated.status, 200);
    assert.equal(paginated.body.requests.length, 2);
    assert.deepEqual(paginated.body.pagination, {
      page: 2,
      limit: 2,
      total: 4,
      totalPages: 2,
    });

    for (const invalidQuery of [
      "?requestId=invalid",
      "?status=UNKNOWN",
      "?page=0",
      "?limit=101",
      "?search=",
      "?unexpected=true",
    ]) {
      const invalid = await list(admin.id, invalidQuery);
      assert.equal(invalid.status, 400);
      assert.equal(
        invalid.body.message,
        "Invalid Admin access request filters",
      );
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
