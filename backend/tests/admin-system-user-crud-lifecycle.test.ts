import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import jwt from "jsonwebtoken";
import app from "../src/app";
import { GlobalRole } from "../src/generated/prisma/enums";
import { prisma } from "../src/utils/prisma";

const jwtSecret = "admin-system-user-crud-lifecycle-test-secret";
process.env.JWT_SECRET = jwtSecret;

test("System Admin user CRUD enforces permissions and protects the final Admin", async () => {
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

  async function api(
    path: string,
    options: {
      userId?: string;
      method?: "GET" | "POST" | "PATCH" | "DELETE";
      body?: object;
    } = {},
  ) {
    const token = options.userId
      ? jwt.sign({ userId: options.userId }, jwtSecret, { expiresIn: "5m" })
      : undefined;
    const hasBody = options.body !== undefined;
    const response = await fetch(`${baseUrl}/api/admin${path}`, {
      method: options.method ?? "GET",
      headers: {
        ...(token ? { cookie: `token=${token}` } : {}),
        ...(hasBody ? { "content-type": "application/json" } : {}),
      },
      body: hasBody ? JSON.stringify(options.body) : undefined,
    });
    const text = await response.text();

    return {
      status: response.status,
      body: text ? JSON.parse(text) : undefined,
    };
  }

  try {
    const firstAdmin = await createUser("crud_first_admin", GlobalRole.SUPER_ADMIN);
    const secondAdmin = await createUser(
      "crud_second_admin",
      GlobalRole.SUPER_ADMIN,
    );
    const normalUser = await createUser("crud_normal_user", GlobalRole.USER);
    const managedUser = await createUser("crud_managed_user", GlobalRole.ADMIN);

    const newAccount = { username: `created_${suffix}`, email: `created_${suffix}@test.local`, password: "test-password" };
    const protectedOperations = [
      { path: "/users", method: "POST" as const, body: newAccount },
      { path: "/users", method: "GET" as const },
      { path: `/users/${managedUser.id}`, method: "GET" as const },
      {
        path: `/users/${managedUser.id}`,
        method: "PATCH" as const,
        body: { username: `forbidden_${suffix}` },
      },
      {
        path: `/users/${managedUser.id}/role`,
        method: "PATCH" as const,
        body: { globalRole: GlobalRole.USER },
      },
      { path: `/users/${managedUser.id}`, method: "DELETE" as const },
    ];

    for (const operation of protectedOperations) {
      assert.equal(
        (
          await api(operation.path, {
            method: operation.method,
            body: operation.body,
          })
        ).status,
        401,
      );
      assert.equal(
        (
          await api(operation.path, {
            userId: normalUser.id,
            method: operation.method,
            body: operation.body,
          })
        ).status,
        403,
      );
    }

    const created = await api("/users", { userId: firstAdmin.id, method: "POST", body: newAccount });
    assert.equal(created.status, 201);
    userIds.push(created.body.id);
    assert.equal(created.body.globalRole, GlobalRole.USER);
    assert.equal("passwordHash" in created.body, false);
    assert.equal((await api("/users", {
      userId: firstAdmin.id, method: "POST", body: { ...newAccount, email: `second_${newAccount.email}`, username: newAccount.username.toUpperCase() },
    })).status, 409);

    const listed = await api(`/users?search=${managedUser.username}`, {
      userId: firstAdmin.id,
    });
    assert.equal(listed.status, 200);
    assert.equal(listed.body.users.length, 1);
    assert.equal(listed.body.users[0].id, managedUser.id);
    assert.equal("passwordHash" in listed.body.users[0], false);

    const details = await api(`/users/${managedUser.id}`, {
      userId: firstAdmin.id,
    });
    assert.equal(details.status, 200);
    assert.equal(details.body.id, managedUser.id);
    assert.equal(details.body.globalRole, GlobalRole.ADMIN);
    assert.equal("passwordHash" in details.body, false);

    const updatedUsername = `crud_updated_${suffix}`;
    const updatedEmail = `crud_updated_${suffix}@test.local`;
    const updated = await api(`/users/${managedUser.id}`, {
      userId: firstAdmin.id,
      method: "PATCH",
      body: {
        username: updatedUsername,
        email: updatedEmail,
      },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.username, updatedUsername);
    assert.equal(updated.body.email, updatedEmail);
    assert.equal(updated.body.globalRole, GlobalRole.ADMIN);
    assert.equal("notification" in updated.body, false);
    assert.equal(
      await prisma.notification.count({
        where: {
          recipientId: managedUser.id,
          actorId: firstAdmin.id,
          eventType: "ACCOUNT_UPDATED_BY_ADMIN",
        },
      }),
      1,
    );

    const roleChanged = await api(`/users/${managedUser.id}/role`, {
      userId: firstAdmin.id,
      method: "PATCH",
      body: { globalRole: GlobalRole.USER },
    });
    assert.equal(roleChanged.status, 200);
    assert.equal(roleChanged.body.globalRole, GlobalRole.USER);
    assert.equal(
      await prisma.notification.count({
        where: {
          recipientId: managedUser.id,
          actorId: firstAdmin.id,
          eventType: "GLOBAL_ROLE_UPDATED",
        },
      }),
      1,
    );

    const unchangedRole = await api(`/users/${managedUser.id}/role`, {
      userId: firstAdmin.id,
      method: "PATCH",
      body: { globalRole: GlobalRole.USER },
    });
    assert.equal(unchangedRole.status, 409);
    assert.equal(
      unchangedRole.body.message,
      "User already has this global role",
    );

    const directAdminPromotion = await api(`/users/${managedUser.id}/role`, {
      userId: firstAdmin.id,
      method: "PATCH",
      body: { globalRole: GlobalRole.ADMIN },
    });
    assert.equal(directAdminPromotion.status, 409);
    assert.equal(
      directAdminPromotion.body.message,
      "Admin promotion requires an approved Admin access request",
    );

    const deletedManagedUser = await api(`/users/${managedUser.id}`, {
      userId: firstAdmin.id,
      method: "DELETE",
    });
    assert.equal(deletedManagedUser.status, 204);
    assert.equal(
      await prisma.user.findUnique({ where: { id: managedUser.id } }),
      null,
    );
    assert.equal(
      (
        await api(`/users/${managedUser.id}`, {
          userId: firstAdmin.id,
        })
      ).status,
      404,
    );

    const deletedSecondAdmin = await api(`/users/${secondAdmin.id}`, {
      userId: firstAdmin.id,
      method: "DELETE",
    });
    assert.equal(deletedSecondAdmin.status, 204);

    const adminStateBeforeFinalAdminGuards = await prisma.user.findMany({
      where: { globalRole: GlobalRole.SUPER_ADMIN },
      select: { id: true, globalRole: true },
    });
    assert.deepEqual(adminStateBeforeFinalAdminGuards, [
      { id: firstAdmin.id, globalRole: GlobalRole.SUPER_ADMIN },
    ]);

    const deleteFinalAdmin = await api(`/users/${firstAdmin.id}`, {
      userId: firstAdmin.id,
      method: "DELETE",
    });
    assert.equal(deleteFinalAdmin.status, 409);
    assert.equal(
      deleteFinalAdmin.body.message,
      "The last System Admin cannot be deleted",
    );

    const demoteFinalAdmin = await api(`/users/${firstAdmin.id}/role`, {
      userId: firstAdmin.id,
      method: "PATCH",
      body: { globalRole: GlobalRole.USER },
    });
    assert.equal(demoteFinalAdmin.status, 409);
    assert.equal(
      demoteFinalAdmin.body.message,
      "The last System Admin cannot be demoted",
    );

    const remainingAdmin = await prisma.user.findUniqueOrThrow({
      where: { id: firstAdmin.id },
      select: { globalRole: true },
    });
    assert.equal(remainingAdmin.globalRole, GlobalRole.SUPER_ADMIN);
    assert.equal(
      await prisma.user.count({ where: { globalRole: GlobalRole.SUPER_ADMIN } }),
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
