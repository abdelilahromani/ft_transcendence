import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import jwt from "jsonwebtoken";
import app from "../src/app";
import { GlobalRole } from "../src/generated/prisma/enums";
import { prisma } from "../src/utils/prisma";

const jwtSecret = "admin-user-list-filters-test-secret";
process.env.JWT_SECRET = jwtSecret;

test("only System Admins can list, search, and filter platform users", async () => {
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
        email: `${label}_${suffix}@example.test`,
        globalRole,
      },
      select: {
        id: true,
        username: true,
        email: true,
      },
    });
    userIds.push(user.id);
    return user;
  }

  async function list(userId?: string, query = "") {
    const token = userId
      ? jwt.sign({ userId }, jwtSecret, { expiresIn: "5m" })
      : undefined;
    const response = await fetch(`${baseUrl}/api/admin/users${query}`, {
      headers: token ? { cookie: `token=${token}` } : undefined,
    });
    const text = await response.text();
    return {
      status: response.status,
      body: text ? JSON.parse(text) : undefined,
    };
  }

  try {
    const admin = await createUser("platform_admin", GlobalRole.SUPER_ADMIN);
    const secondAdmin = await createUser(
      "platform_second_admin",
      GlobalRole.ADMIN,
    );
    const userOne = await createUser("platform_alpha", GlobalRole.USER);
    const userTwo = await createUser("platform_beta", GlobalRole.USER);
    assert.equal((await list()).status, 401);
    for (const denied of [secondAdmin, userOne]) {
      assert.equal((await list(denied.id)).status, 403);
    }

    assert.equal((await list(admin.id)).status, 200);
    const all = await list(admin.id, `?search=${suffix}`);
    assert.equal(all.status, 200);
    assert.equal(all.body.users.length, 4);
    assert.deepEqual(all.body.pagination, {
      page: 1,
      limit: 20,
      total: 4,
      totalPages: 1,
    });
    assert.equal(
      all.body.users.some(
        (user: object) =>
          "passwordHash" in user || "intraId" in user,
      ),
      false,
    );

    const roleFilter = await list(admin.id, `?globalRole=USER&search=${suffix}`);
    assert.equal(roleFilter.status, 200);
    assert.deepEqual(
      roleFilter.body.users
        .map((user: { id: string }) => user.id)
        .sort(),
      [userOne.id, userTwo.id].sort(),
    );

    const usernameSearch = await list(
      admin.id,
      `?search=${encodeURIComponent(userOne.username.toUpperCase())}`,
    );
    assert.equal(usernameSearch.body.users.length, 1);
    assert.equal(usernameSearch.body.users[0].id, userOne.id);

    const emailSearch = await list(
      admin.id,
      `?search=${encodeURIComponent(userTwo.email.toUpperCase())}`,
    );
    assert.equal(emailSearch.body.users.length, 1);
    assert.equal(emailSearch.body.users[0].id, userTwo.id);

    const combined = await list(
      admin.id,
      `?globalRole=ADMIN&search=${encodeURIComponent(secondAdmin.username)}`,
    );
    assert.equal(combined.body.users.length, 1);
    assert.equal(combined.body.users[0].id, secondAdmin.id);

    const sorted = await list(
      admin.id,
      `?search=${suffix}&sort=username&order=asc&page=2&limit=2`,
    );
    assert.equal(sorted.status, 200);
    assert.equal(sorted.body.users.length, 2);
    assert.deepEqual(sorted.body.pagination, {
      page: 2,
      limit: 2,
      total: 4,
      totalPages: 2,
    });
    const expectedOrder = [
      admin.username,
      secondAdmin.username,
      userOne.username,
      userTwo.username,
    ].sort();
    assert.deepEqual(
      sorted.body.users.map((user: { username: string }) => user.username),
      expectedOrder.slice(2, 4),
    );

    const specialUsername = `literal-${suffix}%_\\`;
    await prisma.user.update({
      where: { id: userOne.id },
      data: { username: specialUsername },
    });
    for (const search of [`${suffix}%`, `${suffix}%_\\`]) {
      const literal = await list(admin.id, `?search=${encodeURIComponent(search)}`);
      assert.equal(literal.status, 200);
      assert.deepEqual(literal.body.users.map(({ id }: { id: string }) => id), [userOne.id]);
    }

    for (const invalidQuery of [
      "?globalRole=OWNER",
      "?globalRole=MODERATOR",
      "?globalRole=GUEST",
      "?page=0",
      "?limit=101",
      "?search=",
      "?sort=passwordHash",
      "?order=random",
      "?unexpected=true",
    ]) {
      const invalid = await list(admin.id, invalidQuery);
      assert.equal(invalid.status, 400);
      assert.equal(invalid.body.message, "Invalid Admin user filters");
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
