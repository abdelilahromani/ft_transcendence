import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import jwt from "jsonwebtoken";
import app from "../src/app";
import { GlobalRole } from "../src/generated/prisma/enums";
import {
  createTeamService,
  TeamAdminRequiredError,
} from "../src/services/team.service";
import { prisma } from "../src/utils/prisma";

const jwtSecret = "team-creation-permissions-test-secret";
process.env.JWT_SECRET = jwtSecret;

test("only ADMIN and SUPER_ADMIN accounts can create a team", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const userIds: string[] = [];
  const teamIds: string[] = [];
  const server = createServer(app);

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

  const address = server.address();
  assert(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  async function createUser(name: string, globalRole: GlobalRole) {
    const user = await prisma.user.create({
      data: {
        username: `${name}_${suffix}`,
        email: `${name}_${suffix}@test.local`,
        globalRole,
      },
      select: { id: true },
    });

    userIds.push(user.id);
    return user;
  }

  async function request(userId: string, body: object) {
    const response = await fetch(`${baseUrl}/api/teams`, {
      method: "POST",
      headers: {
        cookie: `token=${jwt.sign({ userId }, jwtSecret)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const text = await response.text();

    return {
      status: response.status,
      body: text ? JSON.parse(text) : undefined,
    };
  }

  try {
    const admin = await createUser("creation_admin", GlobalRole.ADMIN);
    const systemAdmin = await createUser("creation_system", GlobalRole.SUPER_ADMIN);
    const user = await createUser("creation_user", GlobalRole.USER);

    const forbidden = await request(user.id, { name: "Forbidden team" });
    assert.equal(forbidden.status, 403);

    await assert.rejects(
      createTeamService(user.id, { name: "Service bypass" }),
      TeamAdminRequiredError,
    );

    const invalid = await request(admin.id, { name: "" });
    assert.equal(invalid.status, 400);
    assert.ok(invalid.body.errors.fieldErrors.name);

    const createdBySystem = await request(systemAdmin.id, {
      name: `System Admin team ${suffix}`,
    });
    assert.equal(createdBySystem.status, 201);
    teamIds.push(createdBySystem.body.id);
    assert.equal(createdBySystem.body.adminId, systemAdmin.id);

    const created = await request(admin.id, {
      name: `Admin team ${suffix}`,
      description: "Created by the controlling team Admin",
    });
    assert.equal(created.status, 201);
    teamIds.push(created.body.id);

    assert.equal(created.body.createdById, admin.id);
    assert.equal(created.body.adminId, admin.id);
    assert.equal(created.body.role, undefined);

    const storedTeam = await prisma.team.findUniqueOrThrow({
      where: { id: created.body.id },
      select: {
        adminId: true,
        createdById: true,
        admin: {
          select: { globalRole: true },
        },
        _count: {
          select: { members: true },
        },
      },
    });

    assert.equal(storedTeam.adminId, admin.id);
    assert.equal(storedTeam.createdById, admin.id);
    assert.equal(storedTeam.admin.globalRole, GlobalRole.ADMIN);
    assert.equal(storedTeam._count.members, 0);
  } finally {
    try {
      if (teamIds.length > 0) {
        await prisma.team.deleteMany({ where: { id: { in: teamIds } } });
      }

      if (userIds.length > 0) {
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    } finally {
      await prisma.$disconnect();
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  }
});
