import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import app from "../src/app";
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
    // 1 + 2: success returns 201, password is not returned
    const created = await register({ username, email, password: "hello123" });
    assert.equal(created.status, 201);
    assert.equal(created.body.username, username);
    assert.equal(created.body.password, undefined);
    assert.equal(created.body.passwordHash, undefined);

    // 3: invalid input returns 400
    const invalid = await register({
      username: "sa",
      email: otherEmail,
      password: "hello123",
    });
    assert.equal(invalid.status, 400);

    // 4: duplicate username or email returns 409
    const sameUsername = await register({
      username,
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

    // 5: the password stored in the database is hashed
    const row = await prisma.user.findUnique({ where: { email } });
    assert(row);
    assert.notEqual(row.passwordHash, "hello123");
    assert(row.passwordHash?.startsWith("$argon2id$"));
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