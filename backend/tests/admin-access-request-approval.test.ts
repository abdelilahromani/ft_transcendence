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

const jwtSecret = "admin-access-request-approval-test-secret";
process.env.JWT_SECRET = jwtSecret;

test("a System Admin securely approves a pending request atomically", async () => {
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
      select: { id: true },
    });
    userIds.push(user.id);
    return user;
  }

  async function approve(
    requestId: string,
    reviewerId?: string,
    body: object = {},
  ) {
    const token = reviewerId
      ? jwt.sign({ userId: reviewerId }, jwtSecret, { expiresIn: "5m" })
      : undefined;
    const response = await fetch(
      `${baseUrl}/api/admin-access-requests/${requestId}/approve`,
      {
        method: "PATCH",
        headers: {
          ...(token ? { cookie: `token=${token}` } : {}),
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      },
    );
    const text = await response.text();

    return {
      status: response.status,
      body: text ? JSON.parse(text) : undefined,
    };
  }

  try {
    const admin = await createUser("approval_admin", GlobalRole.SUPER_ADMIN);
    const secondAdmin = await createUser(
      "approval_second_admin",
      GlobalRole.SUPER_ADMIN,
    );
    const teamAdmin = await createUser("approval_team_admin", GlobalRole.ADMIN);
    const requester = await createUser("approval_requester", GlobalRole.USER);
    const ineligibleRequester = await createUser(
      "approval_ineligible",
      GlobalRole.USER,
    );
    const concurrentRequester = await createUser(
      "approval_concurrent",
      GlobalRole.USER,
    );
    const selfReviewer = await createUser(
      "approval_self_review",
      GlobalRole.USER,
    );

    const request = await createAdminAccessRequestService(requester.id, {
      reason: "Need platform administration access",
    });

    assert.equal((await approve(request.id)).status, 401);
    assert.equal((await approve(request.id, requester.id)).status, 403);
    assert.equal((await approve(request.id, teamAdmin.id)).status, 403);
    assert.equal((await approve("not-a-uuid", admin.id)).status, 400);
    assert.equal(
      (await approve(randomUUID(), admin.id)).status,
      404,
    );
    assert.equal(
      (await approve(request.id, admin.id, { reviewNote: "" })).status,
      400,
    );
    assert.equal(
      (await approve(request.id, admin.id, { unexpected: true })).status,
      400,
    );

    const approved = await approve(request.id, admin.id, {
      reviewNote: "Approved after review",
    });
    assert.equal(approved.status, 200);
    assert.equal(approved.body.request.status, AdminAccessRequestStatus.APPROVED);
    assert.equal(approved.body.request.reviewedById, admin.id);
    assert.equal(approved.body.request.reviewNote, "Approved after review");
    assert.ok(approved.body.request.reviewedAt);
    assert.equal(approved.body.request.requester.globalRole, GlobalRole.ADMIN);
    assert.equal("notification" in approved.body.request, false);
    const approvalAlert = await prisma.notification.findFirst({
      where: {
        recipientId: requester.id,
        actorId: admin.id,
        eventType: "ADMIN_ACCESS_APPROVED",
      },
    });
    assert.equal(
      approvalAlert?.targetPath,
      `/app/profile/admin-access?requestId=${request.id}`,
    );

    const promotedRequester = await prisma.user.findUniqueOrThrow({
      where: { id: requester.id },
      select: { globalRole: true },
    });
    assert.equal(promotedRequester.globalRole, GlobalRole.ADMIN);

    const repeated = await approve(request.id, secondAdmin.id);
    assert.equal(repeated.status, 409);

    const ineligibleRequest = await createAdminAccessRequestService(
      ineligibleRequester.id,
      { reason: "Will become ineligible before review" },
    );
    await prisma.user.update({
      where: { id: ineligibleRequester.id },
      data: { globalRole: GlobalRole.ADMIN },
    });
    const ineligibleApproval = await approve(
      ineligibleRequest.id,
      admin.id,
    );
    assert.equal(ineligibleApproval.status, 409);

    const rolledBackRequest =
      await prisma.adminAccessRequest.findUniqueOrThrow({
        where: { id: ineligibleRequest.id },
        select: {
          status: true,
          reviewedById: true,
          reviewedAt: true,
          reviewNote: true,
        },
      });
    assert.deepEqual(rolledBackRequest, {
      status: AdminAccessRequestStatus.PENDING,
      reviewedById: null,
      reviewedAt: null,
      reviewNote: null,
    });

    const selfRequest = await createAdminAccessRequestService(
      selfReviewer.id,
      { reason: "Cannot review this request personally" },
    );
    await prisma.user.update({
      where: { id: selfReviewer.id },
      data: { globalRole: GlobalRole.SUPER_ADMIN },
    });
    const selfApproval = await approve(selfRequest.id, selfReviewer.id);
    assert.equal(selfApproval.status, 403);
    assert.equal(
      (
        await prisma.adminAccessRequest.findUniqueOrThrow({
          where: { id: selfRequest.id },
          select: { status: true },
        })
      ).status,
      AdminAccessRequestStatus.PENDING,
    );

    const concurrentRequest = await createAdminAccessRequestService(
      concurrentRequester.id,
      { reason: "Only one Admin may complete this review" },
    );
    const concurrentResults = await Promise.all([
      approve(concurrentRequest.id, admin.id),
      approve(concurrentRequest.id, secondAdmin.id),
    ]);
    assert.deepEqual(
      concurrentResults.map((result) => result.status).sort(),
      [200, 409],
    );
    const concurrentState = await prisma.adminAccessRequest.findUniqueOrThrow({
      where: { id: concurrentRequest.id },
      select: { status: true, reviewedById: true },
    });
    assert.equal(concurrentState.status, AdminAccessRequestStatus.APPROVED);
    assert.ok(
      concurrentState.reviewedById === admin.id ||
        concurrentState.reviewedById === secondAdmin.id,
    );
    assert.equal(
      (
        await prisma.user.findUniqueOrThrow({
          where: { id: concurrentRequester.id },
          select: { globalRole: true },
        })
      ).globalRole,
      GlobalRole.ADMIN,
    );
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
