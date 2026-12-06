import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import app from "../src/app";
import { GlobalRole } from "../src/generated/prisma/enums";
import { prisma } from "../src/utils/prisma";

test("register API", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const username = `sara_${suffix}`;
  const email = `sara_${suffix}@test.local`;
  const otherUsername = `other_${suffix}`;
  const otherEmail = `other_${suffix}@test.local`;

  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

  const address = server.address();
  assert(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  async function register(body: object) {
    const response = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return {
      status: response.status,
      body: JSON.parse(await response.text()),
    };
  }

  try {
    // 1 + 2: success returns 201, password is not returned, and a client
    // cannot promote itself by including a globalRole in the request body.
    const created = await register({
      username,
      email: ` ${email.toUpperCase()} `,
      password: "hello123",
      globalRole: GlobalRole.ADMIN,
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.username, username);
    assert.equal(created.body.email, email);
    assert.equal(created.body.globalRole, GlobalRole.USER);
    assert.equal(created.body.password, undefined);
    assert.equal(created.body.passwordHash, undefined);

    for (const attemptedRole of [
      "MODERATOR",
      "GUEST",
      GlobalRole.SUPER_ADMIN,
    ]) {
      const roleLabel = attemptedRole.toLowerCase();
      const attemptedRoleEmail = `${roleLabel}_${suffix}@test.local`;
      const attemptedRoleRegistration = await register({
        username: `${roleLabel}_${suffix}`,
        email: attemptedRoleEmail,
        password: "hello123",
        globalRole: attemptedRole,
      });

      assert.equal(attemptedRoleRegistration.status, 201);
      assert.equal(
        attemptedRoleRegistration.body.globalRole,
        GlobalRole.USER,
      );
      assert.equal(
        (
          await prisma.user.findUniqueOrThrow({
            where: { email: attemptedRoleEmail },
            select: { globalRole: true },
          })
        ).globalRole,
        GlobalRole.USER,
      );
    }

    const defaultRoleEmail = `default_${suffix}@test.local`;
    const defaultRoleRegistration = await register({
      username: `default_${suffix}`,
      email: defaultRoleEmail,
      password: "hello123",
    });
    assert.equal(defaultRoleRegistration.status, 201);
    assert.equal(defaultRoleRegistration.body.globalRole, GlobalRole.USER);
    assert.equal(
      (
        await prisma.user.findUniqueOrThrow({
          where: { email: defaultRoleEmail },
          select: { globalRole: true },
        })
      ).globalRole,
      GlobalRole.USER,
    );

    // 3: invalid input returns 400
    const invalid = await register({
      username: "sa",
      email: otherEmail,
      password: "hello123",
    });
    assert.equal(invalid.status, 400);

    // 4: duplicate username or email returns 409
    const sameUsername = await register({
      username: username.toUpperCase(),
      email: otherEmail,
      password: "hello123",
    });
    assert.equal(sameUsername.status, 409);

    const sameEmail = await register({
      username: otherUsername,
      email,
      password: "hello123",
    });
    assert.equal(sameEmail.status, 409);

    const sameEmailDifferentCase = await register({
      username: otherUsername,
      email: email.toUpperCase(),
      password: "hello123",
    });
    assert.equal(sameEmailDifferentCase.status, 409);

    // 5: the password stored in the database is hashed
    const row = await prisma.user.findUnique({ where: { email } });
    assert(row);
    assert.notEqual(row.passwordHash, "hello123");
    assert(row.passwordHash?.startsWith("$argon2id$"));
    assert.equal(row.globalRole, GlobalRole.USER);

    const createdRoles = await prisma.user.findMany({
      where: { email: { endsWith: `${suffix}@test.local` } },
      select: { globalRole: true },
    });
    assert.equal(createdRoles.length, 5);
    assert.equal(
      createdRoles.every(({ globalRole }) => globalRole === GlobalRole.USER),
      true,
    );
  } finally {
    await prisma.user.deleteMany({
      where: { email: { endsWith: `${suffix}@test.local` } },
    });
    await prisma.$disconnect();
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
