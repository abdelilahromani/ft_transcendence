import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import {
  AdminAccessRequestStatus,
  GlobalRole,
} from "../src/generated/prisma/enums";
import {
  AdminAccessRequesterNotFoundError,
  AdminAccessRequestAlreadyPendingError,
  AdminAccessRequestNotAllowedError,
  AdminAccessRequestReasonRequiredError,
} from "../src/errors/admin-access-request.errors";
import { createAdminAccessRequestService } from "../src/services/admin-access-request.service";
import { prisma } from "../src/utils/prisma";

test("only USER accounts can create one pending Admin access request", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const userIds: string[] = [];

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

  try {
    const user = await createUser("request_user", GlobalRole.USER);
    const concurrentUser = await createUser(
      "request_concurrent_user",
      GlobalRole.USER,
    );
    const admin = await createUser("request_admin", GlobalRole.ADMIN);
    const systemAdmin = await createUser(
      "request_system_admin",
      GlobalRole.SUPER_ADMIN,
    );
    const moderator = await createUser(
      "request_moderator",
      GlobalRole.MODERATOR,
    );
    const guest = await createUser("request_guest", GlobalRole.GUEST);

    await assert.rejects(
      createAdminAccessRequestService(user.id, { reason: "   " }),
      AdminAccessRequestReasonRequiredError,
    );
    await assert.rejects(
      createAdminAccessRequestService(randomUUID(), {
        reason: "Need to administer the platform",
      }),
      AdminAccessRequesterNotFoundError,
    );

    const created = await createAdminAccessRequestService(user.id, {
      reason: "  Need to administer the platform  ",
    });
    assert.equal(created.requesterId, user.id);
    assert.equal(created.status, AdminAccessRequestStatus.PENDING);
    assert.equal(created.reason, "Need to administer the platform");
    assert.equal(created.reviewedById, null);
    assert.equal(created.reviewedAt, null);
    assert.equal(created.reviewNote, null);
    assert.equal(created.requester.globalRole, GlobalRole.USER);
    assert.ok(created.adminIds.some((adminId) => adminId.id === systemAdmin.id));
    assert.equal(
      await prisma.notification.count({
        where: {
          recipientId: systemAdmin.id,
          actorId: user.id,
          eventType: "ADMIN_ACCESS_REQUESTED",
        },
      }),
      0,
    );

    const storedUser = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { globalRole: true },
    });
    assert.equal(storedUser.globalRole, GlobalRole.USER);

    await assert.rejects(
      createAdminAccessRequestService(user.id, {
        reason: "Duplicate request",
      }),
      AdminAccessRequestAlreadyPendingError,
    );
    assert.equal(
      await prisma.adminAccessRequest.count({ where: { requesterId: user.id } }),
      1,
    );

    await prisma.adminAccessRequest.update({
      where: { id: created.id },
      data: { status: AdminAccessRequestStatus.CANCELLED },
    });
    const createdAfterCancellation =
      await createAdminAccessRequestService(user.id, {
        reason: "Requesting access again",
      });
    assert.equal(
      createdAfterCancellation.status,
      AdminAccessRequestStatus.PENDING,
    );

    for (const account of [systemAdmin, admin, moderator, guest]) {
      await assert.rejects(
        createAdminAccessRequestService(account.id, {
          reason: "Not an eligible USER account",
        }),
        AdminAccessRequestNotAllowedError,
      );
      assert.equal(
        await prisma.adminAccessRequest.count({
          where: { requesterId: account.id },
        }),
        0,
      );
    }

    const concurrentResults = await Promise.allSettled([
      createAdminAccessRequestService(concurrentUser.id, {
        reason: "First concurrent request",
      }),
      createAdminAccessRequestService(concurrentUser.id, {
        reason: "Second concurrent request",
      }),
    ]);
    assert.equal(
      concurrentResults.filter((result) => result.status === "fulfilled")
        .length,
      1,
    );
    const rejected = concurrentResults.find(
      (result) => result.status === "rejected",
    );
    assert(
      rejected?.status === "rejected" &&
        rejected.reason instanceof AdminAccessRequestAlreadyPendingError,
    );
    assert.equal(
      await prisma.adminAccessRequest.count({
        where: {
          requesterId: concurrentUser.id,
          status: AdminAccessRequestStatus.PENDING,
        },
      }),
      1,
    );
  } finally {
    if (userIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await prisma.$disconnect();
  }
});
