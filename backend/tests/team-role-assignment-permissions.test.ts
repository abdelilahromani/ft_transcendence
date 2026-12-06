import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import jwt from "jsonwebtoken";
import app from "../src/app";
import { GlobalRole, TeamRole } from "../src/generated/prisma/enums";
import {
  TeamRoleAssignmentDeniedError,
  updateTeamMemberRoleService,
} from "../src/services/team.service";
import { prisma } from "../src/utils/prisma";

const jwtSecret = "team-role-assignment-test-secret";
process.env.JWT_SECRET = jwtSecret;

test("only the controlling team Admin assigns manager and member roles", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const userIds: string[] = [];
  let teamId: string | undefined;
  const server = createServer(app);

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

  const address = server.address();
  assert(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  async function createUser(
    name: string,
    globalRole: GlobalRole = GlobalRole.USER,
  ) {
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

  async function updateRole(
    actorId: string,
    targetId: string,
    body: object,
  ) {
    const response = await fetch(
      `${baseUrl}/api/teams/${teamId}/members/${targetId}`,
      {
        method: "PATCH",
        headers: {
          cookie: `token=${jwt.sign({ userId: actorId }, jwtSecret)}`,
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
    const admin = await createUser("role_admin", GlobalRole.ADMIN);
    const otherAdmin = await createUser("role_other_admin", GlobalRole.ADMIN);
    const manager = await createUser("role_manager");
    const member = await createUser("role_member");
    const outsider = await createUser("role_outsider");

    const team = await prisma.team.create({
      data: {
        name: `Role assignment ${suffix}`,
        createdById: admin.id,
        adminId: admin.id,
        members: {
          create: [
            { userId: manager.id, role: TeamRole.MANAGER },
            { userId: member.id, role: TeamRole.MEMBER },
            { userId: otherAdmin.id, role: TeamRole.MEMBER },
          ],
        },
      },
      select: { id: true },
    });
    teamId = team.id;

    assert.equal(
      (await updateRole(manager.id, member.id, { role: TeamRole.MANAGER }))
        .status,
      403,
    );
    assert.equal(
      (await updateRole(member.id, manager.id, { role: TeamRole.MEMBER }))
        .status,
      403,
    );
    assert.equal(
      (await updateRole(otherAdmin.id, member.id, { role: TeamRole.MANAGER }))
        .status,
      403,
    );

    await assert.rejects(
      updateTeamMemberRoleService(team.id, member.id, manager.id, {
        role: TeamRole.MANAGER,
      }),
      TeamRoleAssignmentDeniedError,
    );

    const promoted = await updateRole(admin.id, member.id, {
      role: TeamRole.MANAGER,
    });
    assert.equal(promoted.status, 200);
    assert.equal(promoted.body.role, TeamRole.MANAGER);
    assert.equal("notification" in promoted.body, false);
    const roleAlert = await prisma.notification.findFirst({
      where: {
        recipientId: member.id,
        actorId: admin.id,
        eventType: "TEAM_MEMBER_ROLE_UPDATED",
      },
    });
    assert.equal(roleAlert?.targetPath, `/app/teams/${team.id}/members`);

    const demoted = await updateRole(admin.id, manager.id, {
      role: TeamRole.MEMBER,
    });
    assert.equal(demoted.status, 200);
    assert.equal(demoted.body.role, TeamRole.MEMBER);

    const invalidRole = await updateRole(admin.id, member.id, {
      role: "OWNER",
    });
    assert.equal(invalidRole.status, 400);
    assert.ok(invalidRole.body.errors.fieldErrors.role);

    const missingRole = await updateRole(admin.id, member.id, {});
    assert.equal(missingRole.status, 400);
    assert.ok(missingRole.body.errors.fieldErrors.role);

    const missingMember = await updateRole(admin.id, outsider.id, {
      role: TeamRole.MEMBER,
    });
    assert.equal(missingMember.status, 404);

    const removedLegacyAdminRoute = await fetch(
      `${baseUrl}/api/teams/${team.id}/owner`,
      {
        method: "PATCH",
        headers: {
          cookie: `token=${jwt.sign({ userId: admin.id }, jwtSecret)}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ userId: member.id }),
      },
    );
    assert.equal(removedLegacyAdminRoute.status, 404);

    const storedRoles = await prisma.teamMember.findMany({
      where: { teamId: team.id },
      select: { userId: true, role: true },
    });
    const roleByUserId = new Map(
      storedRoles.map((membership) => [membership.userId, membership.role]),
    );
    assert.equal(roleByUserId.get(member.id), TeamRole.MANAGER);
    assert.equal(roleByUserId.get(manager.id), TeamRole.MEMBER);
    assert.equal(roleByUserId.get(otherAdmin.id), TeamRole.MEMBER);

    const teamUrl = `${baseUrl}/api/teams/${team.id}`;
    const [leave, roleDuringLeave] = await Promise.all([
      fetch(`${teamUrl}/members/me`, {
        method: "DELETE",
        headers: { cookie: `token=${jwt.sign({ userId: manager.id }, jwtSecret)}` },
      }),
      updateRole(admin.id, manager.id, { role: TeamRole.MANAGER }),
    ]);
    assert.equal(leave.status, 204);
    assert.ok([200, 404].includes(roleDuringLeave.status));
    const history = await prisma.teamMembershipHistory.findMany({
      where: { teamId: team.id, userId: manager.id },
    });
    assert.deepEqual(history.map(entry => entry.previousRole), [
      roleDuringLeave.status === 200 ? TeamRole.MANAGER : TeamRole.MEMBER,
    ]);

    const [deletion, roleDuringDeletion] = await Promise.all([
      fetch(teamUrl, {
        method: "DELETE",
        headers: { cookie: `token=${jwt.sign({ userId: admin.id }, jwtSecret)}` },
      }),
      updateRole(admin.id, otherAdmin.id, { role: TeamRole.MANAGER }),
    ]);
    assert.equal(deletion.status, 204);
    assert.ok([200, 404].includes(roleDuringDeletion.status));
    assert.equal(await prisma.teamMember.count({ where: { teamId: team.id } }), 0);
  } finally {
    try {
      if (teamId) {
        await prisma.team.deleteMany({ where: { id: teamId } });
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
