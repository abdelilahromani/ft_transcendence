import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import app from "../src/app";
import { GlobalRole } from "../src/generated/prisma/enums";
import { prisma } from "../src/utils/prisma";

process.env.JWT_SECRET = "auth-login-roles-test-secret";

test("registration creates USER accounts and login preserves the stored role", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const server = createServer(app);

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

  const address = server.address();
  assert(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const password = "role-test-password";

  async function request(
    path: string,
    body: object,
    cookie?: string,
  ) {
    const readSession = path === "/api/auth/me" || path === "/api/auth/session";
    const response = await fetch(`${baseUrl}${path}`, {
      method: readSession ? "GET" : "POST",
      headers: {
        ...(readSession
          ? {}
          : { "content-type": "application/json" }),
        ...(cookie ? { cookie } : {}),
      },
      body: readSession ? undefined : JSON.stringify(body),
    });
    const text = await response.text();

    return {
      status: response.status,
      body: text ? JSON.parse(text) : undefined,
      setCookie: response.headers.get("set-cookie"),
    };
  }

  try {
    const username = `role_user_${suffix}`;
    const email = `role_user_${suffix}@test.local`;
    const registered = await request("/api/auth/register", {
      username,
      email,
      password,
      globalRole: GlobalRole.ADMIN,
    });
    assert.equal(registered.status, 201);
    assert.equal(registered.body.globalRole, GlobalRole.USER);

    const stored = await prisma.user.findUniqueOrThrow({
      where: { email },
      select: { id: true, globalRole: true },
    });
    assert.equal(stored.globalRole, GlobalRole.USER);

    await prisma.user.update({
      where: { id: stored.id },
      data: {
        emailVerifiedAt: new Date(),
        globalRole: GlobalRole.ADMIN,
      },
    });

    const loggedIn = await request("/api/auth/login", {
      email: email.toUpperCase(),
      password,
      globalRole: GlobalRole.USER,
    });

    assert.equal(loggedIn.status, 200);
    assert.equal(loggedIn.body.email, email);
    assert.equal(loggedIn.body.globalRole, GlobalRole.ADMIN);
    assert.match(loggedIn.setCookie ?? "", /token=/);
    assert.match(loggedIn.setCookie ?? "", /HttpOnly/i);

    const sessionCookie = loggedIn.setCookie?.split(";", 1)[0];
    assert(sessionCookie);
    const anonymous = await request("/api/auth/session", {});
    assert.equal(anonymous.status, 200);
    assert.equal(anonymous.body, null);
    assert.equal((await request("/api/auth/me", {})).status, 401);
    const publicSession = await request("/api/auth/session", {}, sessionCookie);
    assert.equal(publicSession.status, 200);
    assert.equal(publicSession.body.id, stored.id);
    const currentUser = await request("/api/auth/me", {}, sessionCookie);
    assert.equal(currentUser.status, 200);
    assert.equal(currentUser.body.globalRole, GlobalRole.ADMIN);

    const storedAfterLogin = await prisma.user.findUniqueOrThrow({
      where: { id: stored.id },
      select: { globalRole: true },
    });
    assert.equal(storedAfterLogin.globalRole, GlobalRole.ADMIN);

    const invalidPassword = await request("/api/auth/login", {
      email,
      password: "wrong-password",
    });
    assert.equal(invalidPassword.status, 401);
  } finally {
    try {
      await prisma.user.deleteMany({
        where: { email: { endsWith: `${suffix}@test.local` } },
      });
    } finally {
      await prisma.$disconnect();
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  }
});
