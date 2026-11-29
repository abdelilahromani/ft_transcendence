import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import jwt from "jsonwebtoken";
import app from "../src/app";
import { GlobalRole } from "../src/generated/prisma/enums";
import { prisma } from "../src/utils/prisma";

const jwtSecret = "admin-global-role-management-test-secret";
process.env.JWT_SECRET = jwtSecret;

test("System Admin global-role management enforces secure transitions", async () => {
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

  async function changeRole(
    actorId: string,
    targetId: string,
    globalRole: string,
  ) {
    const response = await fetch(
      `${baseUrl}/api/admin/users/${targetId}/role`,
      {
        method: "PATCH",
        headers: {
          cookie: `token=${jwt.sign({ userId: actorId }, jwtSecret)}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ globalRole }),
      },
    );
    const text = await response.text();
    return {
      status: response.status,
      body: text ? JSON.parse(text) : undefined,
    };
  }

  try {
    const firstAdmin = await createUser("role_first_admin", GlobalRole.SUPER_ADMIN);
    const secondAdmin = await createUser("role_second_admin", GlobalRole.SUPER_ADMIN);
    const user = await createUser("role_user", GlobalRole.USER);
    const moderator = await createUser("role_moderator", GlobalRole.MODERATOR);
    const guest = await createUser("role_guest", GlobalRole.GUEST);

    assert.equal(
      (await changeRole(user.id, guest.id, GlobalRole.USER)).status,
      403,
    );
    assert.equal(
      (await changeRole(firstAdmin.id, user.id, "SUPER_ADMIN")).status,
      400,
    );
    assert.equal(
      (await changeRole(firstAdmin.id, randomUUID(), GlobalRole.USER)).status,
      404,
    );

    const directPromotion = await changeRole(
      firstAdmin.id,
      user.id,
      GlobalRole.ADMIN,
    );
    assert.equal(directPromotion.status, 409);
    assert.equal(
      (
        await prisma.user.findUniqueOrThrow({
          where: { id: user.id },
          select: { globalRole: true },
        })
      ).globalRole,
      GlobalRole.USER,
    );

    const unchanged = await changeRole(
      firstAdmin.id,
      moderator.id,
      GlobalRole.MODERATOR,
    );
    assert.equal(unchanged.status, 409);

    const legacyTransition = await changeRole(
      firstAdmin.id,
      guest.id,
      GlobalRole.MODERATOR,
    );
    assert.equal(legacyTransition.status, 200);
    assert.equal(legacyTransition.body.globalRole, GlobalRole.MODERATOR);

    const selfDemotion = await changeRole(
      firstAdmin.id,
      firstAdmin.id,
      GlobalRole.USER,
    );
    assert.equal(selfDemotion.status, 409);

    const concurrentDemotions = await Promise.all([
      changeRole(firstAdmin.id, secondAdmin.id, GlobalRole.USER),
      changeRole(secondAdmin.id, firstAdmin.id, GlobalRole.USER),
    ]);
    assert.deepEqual(
      concurrentDemotions.map((result) => result.status).sort(),
      [200, 403],
    );
    assert.equal(
      await prisma.user.count({
        where: {
          id: { in: [firstAdmin.id, secondAdmin.id] },
          globalRole: GlobalRole.SUPER_ADMIN,
        },
      }),
      1,
    );

    const survivingAdmin = await prisma.user.findFirstOrThrow({
      where: {
        id: { in: [firstAdmin.id, secondAdmin.id] },
        globalRole: GlobalRole.SUPER_ADMIN,
      },
      select: { id: true },
    });
    const lastAdminDemotion = await changeRole(
      survivingAdmin.id,
      survivingAdmin.id,
      GlobalRole.USER,
    );
    assert.equal(lastAdminDemotion.status, 409);
    assert.equal(
      await prisma.user.count({
        where: {
          id: { in: [firstAdmin.id, secondAdmin.id] },
          globalRole: GlobalRole.SUPER_ADMIN,
        },
      }),
      1,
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
