import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import jwt from "jsonwebtoken";
import app from "../src/app";
import { GlobalRole, TeamRole } from "../src/generated/prisma/enums";
import { prisma } from "../src/utils/prisma";

const jwtSecret = "team-permissions-test-secret";
process.env.JWT_SECRET = jwtSecret;

type TestUser = {
  id: string;
  username: string;
  email: string;
};

async function createUser(
  name: string,
  suffix: string,
  globalRole: GlobalRole = GlobalRole.USER,
): Promise<TestUser> {
  return prisma.user.create({
    data: {
      username: `${name}_${suffix}`,
      email: `${name}_${suffix}@test.local`,
      globalRole,
    },
    select: {
      id: true,
      username: true,
      email: true,
    },
  });
}

test("team API applies global and team permissions together", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const users: TestUser[] = [];
  let teamId: string | undefined;

  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

  const address = server.address();
  assert(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  async function request(
    method: string,
    path: string,
    userId: string,
    body?: object,
  ) {
    const token = jwt.sign({ userId }, jwtSecret, { expiresIn: "5m" });
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        cookie: `token=${token}`,
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    const text = await response.text();
    let responseBody: any;

    try {
      responseBody = text ? JSON.parse(text) : undefined;
    } catch {
      responseBody = text;
    }

    return {
      status: response.status,
      body: responseBody,
    };
  }

  try {
    const teamAdmin = await createUser(
      "permission_team_admin",
      suffix,
      GlobalRole.ADMIN,
    );
    const manager = await createUser("permission_manager", suffix);
    const member = await createUser("permission_member", suffix);
    const secondMember = await createUser("permission_member_two", suffix);
    const candidate = await createUser("permission_candidate", suffix);
    const admin = await createUser(
      "permission_admin",
      suffix,
      GlobalRole.ADMIN,
    );
    const adminMember = await createUser(
      "permission_admin_member",
      suffix,
      GlobalRole.ADMIN,
    );
    const outsider = await createUser("permission_outsider", suffix);
    users.push(
      teamAdmin,
      manager,
      member,
      secondMember,
      candidate,
      admin,
      adminMember,
      outsider,
    );

    const team = await prisma.team.create({
      data: {
        name: `Permission test ${suffix}`,
        createdById: teamAdmin.id,
        adminId: teamAdmin.id,
        members: {
          create: [
            { userId: manager.id, role: TeamRole.MANAGER },
            { userId: member.id, role: TeamRole.MEMBER },
            { userId: secondMember.id, role: TeamRole.MEMBER },
            { userId: adminMember.id, role: TeamRole.MEMBER },
          ],
        },
      },
      select: { id: true },
    });
    teamId = team.id;

    const teamPath = `/api/teams/${teamId}`;
    const membersPath = `${teamPath}/members`;

    for (const user of [teamAdmin, manager, member, secondMember, adminMember]) {
      const details = await request("GET", teamPath, user.id);
      assert.equal(details.status, 200);
    }

    for (const user of [admin, outsider]) {
      const details = await request("GET", teamPath, user.id);
      assert.equal(details.status, 403);

      const update = await request("PATCH", teamPath, user.id, {
        name: "Global role must not bypass membership",
      });
      assert.equal(update.status, 403);
    }

    const secondMemberWrites = [
      request("POST", "/api/teams", secondMember.id, { name: "Member team" }),
      request("PATCH", teamPath, secondMember.id, { name: "Member update" }),
      request("DELETE", teamPath, secondMember.id),
      request("POST", `${teamPath}/invitations`, secondMember.id, {
        inviteeId: candidate.id,
      }),
      request("PATCH", `${membersPath}/${member.id}`, secondMember.id, {
        role: TeamRole.MANAGER,
      }),
      request("DELETE", `${membersPath}/${member.id}`, secondMember.id),
    ];

    for (const response of await Promise.all(secondMemberWrites)) {
      assert.equal(response.status, 403);
    }

    const adminMemberWrites = [
      request("PATCH", teamPath, adminMember.id, {
        name: "Global ADMIN membership is not team administration",
      }),
      request("DELETE", teamPath, adminMember.id),
      request("POST", `${teamPath}/invitations`, adminMember.id, {
        inviteeId: candidate.id,
      }),
      request("PATCH", `${membersPath}/${member.id}`, adminMember.id, {
        role: TeamRole.MANAGER,
      }),
      request("DELETE", `${membersPath}/${member.id}`, adminMember.id),
    ];

    for (const response of await Promise.all(adminMemberWrites)) {
      assert.equal(response.status, 403);
    }

    const removedLegacyAdminRoute = await request(
      "PATCH",
      `${teamPath}/owner`,
      teamAdmin.id,
      { userId: member.id },
    );
    assert.equal(removedLegacyAdminRoute.status, 404);

    const managerUpdate = await request("PATCH", teamPath, manager.id, {
      name: "Manager update",
    });
    assert.equal(managerUpdate.status, 403);

    const managerDelete = await request("DELETE", teamPath, manager.id);
    assert.equal(managerDelete.status, 403);

    const managerRoleChange = await request(
      "PATCH",
      `${membersPath}/${member.id}`,
      manager.id,
      { role: TeamRole.MANAGER },
    );
    assert.equal(managerRoleChange.status, 403);

    const managerInvitation = await request(
      "POST",
      `${teamPath}/invitations`,
      manager.id,
      { inviteeId: candidate.id },
    );
    assert.equal(managerInvitation.status, 201);

    const candidateAcceptance = await request(
      "PATCH",
      `/api/team-invitations/${managerInvitation.body.id}/accept`,
      candidate.id,
    );
    assert.equal(candidateAcceptance.status, 200);

    const teamAdminUpdate = await request("PATCH", teamPath, teamAdmin.id, {
      name: `Updated permission test ${suffix}`,
    });
    assert.equal(teamAdminUpdate.status, 200);
    assert.equal("notifications" in teamAdminUpdate.body, false);
    const updatedTeamAlerts = await prisma.notification.findMany({
      where: { actorId: teamAdmin.id, eventType: "TEAM_UPDATED" },
      select: { recipientId: true },
    });
    assert.deepEqual(
      new Set(updatedTeamAlerts.map((alert) => alert.recipientId)),
      new Set([manager.id, member.id, secondMember.id, adminMember.id, candidate.id]),
    );
    const unchangedTeam = await request("PATCH", teamPath, teamAdmin.id, {
      name: teamAdminUpdate.body.name,
    });
    assert.equal(unchangedTeam.status, 200);
    assert.equal(unchangedTeam.body.updatedAt, teamAdminUpdate.body.updatedAt);
    assert.equal(
      await prisma.notification.count({
        where: { actorId: teamAdmin.id, eventType: "TEAM_UPDATED" },
      }),
      updatedTeamAlerts.length,
    );

    const teamAdminRoleChange = await request(
      "PATCH",
      `${membersPath}/${candidate.id}`,
      teamAdmin.id,
      { role: TeamRole.MANAGER },
    );
    assert.equal(teamAdminRoleChange.status, 200);

    const deleteTeam = await request("DELETE", teamPath, teamAdmin.id);
    assert.equal(deleteTeam.status, 204);
    const deletedTeamAlerts = await prisma.notification.findMany({
      where: { actorId: teamAdmin.id, eventType: "TEAM_DELETED" },
      select: { recipientId: true },
    });
    assert.deepEqual(
      new Set(deletedTeamAlerts.map((alert) => alert.recipientId)),
      new Set([manager.id, member.id, secondMember.id, adminMember.id, candidate.id]),
    );
    teamId = undefined;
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
