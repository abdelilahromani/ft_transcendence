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

const jwtSecret = "admin-access-request-rejection-test-secret";
process.env.JWT_SECRET = jwtSecret;

test("a System Admin rejects a pending request with reviewer information", async () => {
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

  async function review(
    action: "approve" | "reject",
    requestId: string,
    reviewerId?: string,
    body: object = {},
  ) {
    const token = reviewerId
      ? jwt.sign({ userId: reviewerId }, jwtSecret, { expiresIn: "5m" })
      : undefined;
    const response = await fetch(
      `${baseUrl}/api/admin-access-requests/${requestId}/${action}`,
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
    const admin = await createUser("rejection_admin", GlobalRole.SUPER_ADMIN);
    const secondAdmin = await createUser(
      "rejection_second_admin",
      GlobalRole.SUPER_ADMIN,
    );
    const teamAdmin = await createUser("rejection_team_admin", GlobalRole.ADMIN);
    const requester = await createUser("rejection_requester", GlobalRole.USER);
    const noNoteRequester = await createUser(
      "rejection_no_note",
      GlobalRole.USER,
    );
    const concurrentRequester = await createUser(
      "rejection_concurrent",
      GlobalRole.USER,
    );

    const request = await createAdminAccessRequestService(requester.id, {
      reason: "Request that will be rejected",
    });

    assert.equal((await review("reject", request.id)).status, 401);
    assert.equal(
      (await review("reject", request.id, requester.id)).status,
      403,
    );
    assert.equal(
      (await review("reject", request.id, teamAdmin.id)).status,
      403,
    );
    assert.equal(
      (await review("reject", "not-a-uuid", admin.id)).status,
      400,
    );
    assert.equal(
      (await review("reject", randomUUID(), admin.id)).status,
      404,
    );
    assert.equal(
      (await review("reject", request.id, admin.id, { reviewNote: "" }))
        .status,
      400,
    );
    assert.equal(
      (await review("reject", request.id, admin.id, { unexpected: true }))
        .status,
      400,
    );

    const rejected = await review("reject", request.id, admin.id, {
      reviewNote: "Insufficient justification",
    });
    assert.equal(rejected.status, 200);
    assert.equal(rejected.body.request.status, AdminAccessRequestStatus.REJECTED);
    assert.equal(rejected.body.request.reviewedById, admin.id);
    assert.equal(
      rejected.body.request.reviewNote,
      "Insufficient justification",
    );
    assert.ok(rejected.body.request.reviewedAt);
    assert.equal(rejected.body.request.reviewedBy.id, admin.id);
    assert.equal(rejected.body.request.requester.globalRole, GlobalRole.USER);
    const rejectionAlert = await prisma.notification.findFirst({
      where: {
        recipientId: requester.id,
        actorId: admin.id,
        eventType: "ADMIN_ACCESS_REJECTED",
      },
    });
    assert.equal(
      rejectionAlert?.targetPath,
      `/app/profile/admin-access?requestId=${request.id}`,
    );
    assert.equal(
      (
        await prisma.user.findUniqueOrThrow({
          where: { id: requester.id },
          select: { globalRole: true },
        })
      ).globalRole,
      GlobalRole.USER,
    );

    assert.equal(
      (await review("reject", request.id, secondAdmin.id)).status,
      409,
    );

    const noNoteRequest = await createAdminAccessRequestService(
      noNoteRequester.id,
      { reason: "Reject without a note" },
    );
    const rejectedWithoutNote = await review(
      "reject",
      noNoteRequest.id,
      admin.id,
    );
    assert.equal(rejectedWithoutNote.status, 200);
    assert.equal(rejectedWithoutNote.body.request.reviewNote, null);

    const concurrentRequest = await createAdminAccessRequestService(
      concurrentRequester.id,
      { reason: "Approve and reject cannot both win" },
    );
    const concurrentResults = await Promise.all([
      review("approve", concurrentRequest.id, admin.id),
      review("reject", concurrentRequest.id, secondAdmin.id, {
        reviewNote: "Rejected concurrently",
      }),
    ]);
    assert.deepEqual(
      concurrentResults.map((result) => result.status).sort(),
      [200, 409],
    );

    const finalRequest = await prisma.adminAccessRequest.findUniqueOrThrow({
      where: { id: concurrentRequest.id },
      select: { status: true, reviewedById: true, reviewedAt: true },
    });
    assert.ok(
      finalRequest.status === AdminAccessRequestStatus.APPROVED ||
        finalRequest.status === AdminAccessRequestStatus.REJECTED,
    );
    assert.ok(finalRequest.reviewedById);
    assert.ok(finalRequest.reviewedAt);

    const finalRequester = await prisma.user.findUniqueOrThrow({
      where: { id: concurrentRequester.id },
      select: { globalRole: true },
    });
    assert.equal(
      finalRequester.globalRole,
      finalRequest.status === AdminAccessRequestStatus.APPROVED
        ? GlobalRole.ADMIN
        : GlobalRole.USER,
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
