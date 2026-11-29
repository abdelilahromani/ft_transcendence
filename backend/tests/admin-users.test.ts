import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import jwt from "jsonwebtoken";
import app from "../src/app";
import { GlobalRole, TeamRole } from "../src/generated/prisma/enums";
import { prisma } from "../src/utils/prisma";

const testJwtSecret = "admin-users-test-secret";
process.env.JWT_SECRET = testJwtSecret;

type TestUser = {
  id: string;
  username: string;
};

async function createUser(
  label: string,
  suffix: string,
  globalRole: GlobalRole,
): Promise<TestUser> {
  return prisma.user.create({
    data: {
      username: `${label}_${suffix}`,
      email: `${label}_${suffix}@test.local`,
      globalRole,
    },
    select: {
      id: true,
      username: true,
    },
  });
}

test("admin user API respects global roles", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const users: TestUser[] = [];
  let teamId: string | undefined;
  const server = createServer(app);

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  async function request(
    path: string,
    userId?: string,
    options?: { method?: string; body?: object },
  ) {
    const token = userId
      ? jwt.sign({ userId }, testJwtSecret, { expiresIn: "5m" })
      : undefined;
    const response = await fetch(`${baseUrl}${path}`, {
      method: options?.method,
      headers: {
        ...(token ? { cookie: `token=${token}` } : {}),
        ...(options?.body ? { "content-type": "application/json" } : {}),
      },
      body: options?.body ? JSON.stringify(options.body) : undefined,
    });
    const text = await response.text();

    return {
      status: response.status,
      body: text ? JSON.parse(text) : undefined,
    };
  }

  try {
    const admin = await createUser("admin", suffix, GlobalRole.SUPER_ADMIN);
    const moderator = await createUser(
      "moderator",
      suffix,
      GlobalRole.MODERATOR,
    );
    const normalUser = await createUser("user", suffix, GlobalRole.USER);
    const guest = await createUser("guest", suffix, GlobalRole.GUEST);
    users.push(admin, moderator, normalUser, guest);

    const noAuth = await request("/api/admin/users");
    assert.equal(noAuth.status, 401);

    const adminList = await request("/api/admin/users", admin.id);
    assert.equal(adminList.status, 200);
    assert(adminList.body.users.some((user: TestUser) => user.id === admin.id));
    assert.equal("passwordHash" in adminList.body.users[0], false);

    const moderatorList = await request("/api/admin/users", moderator.id);
    assert.equal(moderatorList.status, 403);

    const userList = await request("/api/admin/users", normalUser.id);
    assert.equal(userList.status, 403);

    const guestList = await request("/api/admin/users", guest.id);
    assert.equal(guestList.status, 403);

    const adminDetails = await request(
      `/api/admin/users/${normalUser.id}`,
      admin.id,
    );
    assert.equal(adminDetails.status, 200);
    assert.equal(adminDetails.body.username, normalUser.username);
    assert.equal("passwordHash" in adminDetails.body, false);

    const moderatorDetails = await request(
      `/api/admin/users/${normalUser.id}`,
      moderator.id,
    );
    assert.equal(moderatorDetails.status, 403);

    const invalidId = await request("/api/admin/users/not-a-uuid", admin.id);
    assert.equal(invalidId.status, 400);

    const missingUser = await request(
      `/api/admin/users/${randomUUID()}`,
      admin.id,
    );
    assert.equal(missingUser.status, 404);

    const moderatorUpdate = await request(
      `/api/admin/users/${normalUser.id}`,
      moderator.id,
      {
        method: "PATCH",
        body: { globalRole: GlobalRole.MODERATOR },
      },
    );
    assert.equal(moderatorUpdate.status, 403);

    const updatedUser = await request(
      `/api/admin/users/${normalUser.id}`,
      admin.id,
      {
        method: "PATCH",
        body: {
          username: `updated_${suffix}`,
          email: `updated_${suffix}@test.local`,
        },
      },
    );
    assert.equal(updatedUser.status, 200);
    assert.equal(updatedUser.body.username, `updated_${suffix}`);
    assert.equal(updatedUser.body.globalRole, GlobalRole.USER);
    assert.equal("passwordHash" in updatedUser.body, false);

    const updatedRole = await request(
      `/api/admin/users/${normalUser.id}/role`,
      admin.id,
      {
        method: "PATCH",
        body: { globalRole: GlobalRole.MODERATOR },
      },
    );
    assert.equal(updatedRole.status, 200);
    assert.equal(updatedRole.body.globalRole, GlobalRole.MODERATOR);

    const duplicateEmail = await request(
      `/api/admin/users/${normalUser.id}`,
      admin.id,
      {
        method: "PATCH",
        body: { email: `${guest.username}@test.local` },
      },
    );
    assert.equal(duplicateEmail.status, 409);

    const invalidBody = await request(
      `/api/admin/users/${normalUser.id}`,
      admin.id,
      { method: "PATCH", body: {} },
    );
    assert.equal(invalidBody.status, 400);

    const invalidRole = await request(
      `/api/admin/users/${normalUser.id}/role`,
      admin.id,
      {
        method: "PATCH",
        body: { globalRole: "SUPER_ADMIN" },
      },
    );
    assert.equal(invalidRole.status, 400);

    const missingUpdate = await request(
      `/api/admin/users/${randomUUID()}/role`,
      admin.id,
      {
        method: "PATCH",
        body: { globalRole: GlobalRole.USER },
      },
    );
    assert.equal(missingUpdate.status, 404);

    const lastAdmin = await request(`/api/admin/users/${admin.id}`, admin.id, {
      method: "PATCH",
      body: { globalRole: GlobalRole.USER },
    });
    assert.equal(lastAdmin.status, 400);

    const selfRoleChange = await request(
      `/api/admin/users/${admin.id}/role`,
      admin.id,
      {
        method: "PATCH",
        body: { globalRole: GlobalRole.USER },
      },
    );
    assert.equal(selfRoleChange.status, 409);

    await prisma.user.update({
      where: { id: normalUser.id },
      data: { globalRole: GlobalRole.ADMIN },
    });

    const team = await prisma.team.create({
      data: {
        name: `Admin permission test ${suffix}`,
        createdById: normalUser.id,
        adminId: normalUser.id,
        members: {
          create: [
            {
              userId: normalUser.id,
              role: TeamRole.MEMBER,
            },
            {
              userId: guest.id,
              role: TeamRole.MEMBER,
            },
          ],
        },
      },
      select: { id: true },
    });
    teamId = team.id;

    const teamAdminToGuest = await request(
      `/api/admin/users/${normalUser.id}/role`,
      admin.id,
      {
        method: "PATCH",
        body: { globalRole: GlobalRole.GUEST },
      },
    );
    assert.equal(teamAdminToGuest.status, 409);

    const moderatorDelete = await request(
      `/api/admin/users/${guest.id}`,
      moderator.id,
      { method: "DELETE" },
    );
    assert.equal(moderatorDelete.status, 403);

    const selfDelete = await request(
      `/api/admin/users/${admin.id}`,
      admin.id,
      { method: "DELETE" },
    );
    assert.equal(selfDelete.status, 409);
    assert.equal(
      selfDelete.body.message,
      "The last System Admin cannot be deleted",
    );

    const teamAdminDelete = await request(
      `/api/admin/users/${normalUser.id}`,
      admin.id,
      { method: "DELETE" },
    );
    assert.equal(teamAdminDelete.status, 409);

    const invalidDelete = await request(
      "/api/admin/users/not-a-uuid",
      admin.id,
      { method: "DELETE" },
    );
    assert.equal(invalidDelete.status, 400);

    const missingDelete = await request(
      `/api/admin/users/${randomUUID()}`,
      admin.id,
      { method: "DELETE" },
    );
    assert.equal(missingDelete.status, 404);

    const secondAdmin = await createUser(
      "second_admin",
      suffix,
      GlobalRole.SUPER_ADMIN,
    );
    users.push(secondAdmin);

    const selfDeleteWithSecondAdmin = await request(
      `/api/admin/users/${admin.id}`,
      admin.id,
      { method: "DELETE" },
    );
    assert.equal(selfDeleteWithSecondAdmin.status, 409);
    assert.equal(
      selfDeleteWithSecondAdmin.body.message,
      "Use the account settings to delete your own account",
    );

    const secondAdminDelete = await request(
      `/api/admin/users/${secondAdmin.id}`,
      admin.id,
      { method: "DELETE" },
    );
    assert.equal(secondAdminDelete.status, 204);

    const guestDelete = await request(
      `/api/admin/users/${guest.id}`,
      admin.id,
      { method: "DELETE" },
    );
    assert.equal(guestDelete.status, 204);

    const deletedGuest = await prisma.user.findUnique({
      where: { id: guest.id },
    });
    assert.equal(deletedGuest, null);

    const deletedMembership = await prisma.teamMember.findUnique({
      where: {
        teamId_userId: {
          teamId,
          userId: guest.id,
        },
      },
    });
    assert.equal(deletedMembership, null);
  } finally {
    if (teamId) {
      await prisma.team.deleteMany({ where: { id: teamId } });
    }

    if (users.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: users.map((user) => user.id) } },
      });
    }

    await prisma.$disconnect();
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
