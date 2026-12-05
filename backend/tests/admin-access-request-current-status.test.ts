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

const jwtSecret = "admin-access-request-status-test-secret";
process.env.JWT_SECRET = jwtSecret;

test("a user can view only their latest Admin access request status", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const userIds: string[] = [];
  const server = createServer(app);

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  async function createUser(label: string) {
    const user = await prisma.user.create({
      data: {
        username: `${label}_${suffix}`,
        email: `${label}_${suffix}@test.local`,
        globalRole: GlobalRole.USER,
      },
      select: { id: true },
    });
    userIds.push(user.id);
    return user;
  }

  async function getStatus(userId?: string, path = "") {
    const token = userId
      ? jwt.sign({ userId }, jwtSecret, { expiresIn: "5m" })
      : undefined;
    const response = await fetch(
      `${baseUrl}/api/admin-access-requests/me${path}`,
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
    const user = await createUser("request_status_user");
    const otherUser = await createUser("request_status_other");
    const emptyUser = await createUser("request_status_empty");

    const unauthenticated = await getStatus();
    assert.equal(unauthenticated.status, 401);

    const empty = await getStatus(emptyUser.id);
    assert.equal(empty.status, 200);
    assert.deepEqual(empty.body, { request: null });

    const firstRequest = await createAdminAccessRequestService(user.id, {
      reason: "First request",
    });
    await prisma.adminAccessRequest.update({
      where: { id: firstRequest.id },
      data: { status: AdminAccessRequestStatus.CANCELLED },
    });
    const latestRequest = await createAdminAccessRequestService(user.id, {
      reason: "Latest request",
    });
    const otherRequest = await createAdminAccessRequestService(otherUser.id, {
      reason: "Other user's private request",
    });

    const current = await getStatus(user.id);
    assert.equal(current.status, 200);
    assert.equal(current.body.request.id, latestRequest.id);
    assert.equal(current.body.request.requesterId, user.id);
    assert.equal(current.body.request.status, AdminAccessRequestStatus.PENDING);
    assert.equal(current.body.request.reason, "Latest request");
    assert.equal(current.body.request.requester.globalRole, GlobalRole.USER);
    assert.equal("passwordHash" in current.body.request.requester, false);
    assert.notEqual(current.body.request.id, otherRequest.id);
    assert.notEqual(current.body.request.requesterId, otherUser.id);

    const otherCurrent = await getStatus(otherUser.id);
    assert.equal(otherCurrent.status, 200);
    assert.equal(otherCurrent.body.request.id, otherRequest.id);
    assert.equal(otherCurrent.body.request.requesterId, otherUser.id);

    const review = await prisma.adminAccessRequest.update({
      where: { id: firstRequest.id },
      data: {
        status: AdminAccessRequestStatus.REJECTED,
        reviewedAt: new Date(),
        reviewNote: "Please explain what the team will do",
      },
    });
    const reviewPath = `/reviews?requestId=${review.id}`;
    assert.equal((await getStatus(undefined, reviewPath)).status, 401);
    assert.equal((await getStatus(user.id, "/reviews?requestId=invalid")).status, 400);
    const ownReview = await getStatus(user.id, reviewPath);
    assert.equal(ownReview.status, 200);
    assert.equal(ownReview.body.requests.length, 1);
    assert.equal(ownReview.body.requests[0].reviewNote, review.reviewNote);
    const foreignReview = await getStatus(otherUser.id, reviewPath);
    assert.equal(foreignReview.status, 200);
    assert.deepEqual(foreignReview.body.requests, []);

    const history = await getStatus(user.id, "/reviews?status=REJECTED");
    assert.deepEqual(history.body.requests.map(({ id }: { id: string }) => id), [review.id]);
    assert.equal(history.body.pagination.total, 1);
    const pending = await getStatus(user.id, `/reviews?requestId=${latestRequest.id}`);
    assert.deepEqual(pending.body.requests, []);

    const deletedUser = await createUser("request_status_deleted");
    const deletedToken = deletedUser.id;
    await prisma.user.delete({ where: { id: deletedUser.id } });
    const deletedSession = await getStatus(deletedToken);
    assert.equal(deletedSession.status, 401);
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
