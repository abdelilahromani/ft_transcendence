import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import jwt from "jsonwebtoken";
import app from "../src/app";
import {
  GlobalRole,
  TeamInvitationStatus,
  TeamMembershipEndReason,
  TeamRole,
} from "../src/generated/prisma/enums";
import { prisma } from "../src/utils/prisma";

const jwtSecret = "team-access-behavior-test-secret";
process.env.JWT_SECRET = jwtSecret;

test("team access includes its admin and accepted members only", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const userIds: string[] = [];
  let teamId: string | undefined;
  let otherTeamId: string | undefined;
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
      select: { id: true, email: true },
    });

    userIds.push(user.id);
    return user;
  }

  async function get(path: string, userId: string) {
    const response = await fetch(`${baseUrl}${path}`, {
      headers: {
        cookie: `token=${jwt.sign({ userId }, jwtSecret)}`,
      },
    });
    const text = await response.text();

    return {
      status: response.status,
      body: text ? JSON.parse(text) : undefined,
    };
  }

  try {
    const admin = await createUser("access_admin", GlobalRole.ADMIN);
    const otherAdmin = await createUser("access_other_admin", GlobalRole.ADMIN);
    const manager = await createUser("access_manager");
    const member = await createUser("access_member");
    const pending = await createUser("access_pending");
    const refused = await createUser("access_refused");
    const outsider = await createUser("access_outsider");
    const formerMember = await createUser("access_former_member");

    const team = await prisma.team.create({
      data: {
        name: `Access behavior ${suffix}`,
        createdById: admin.id,
        adminId: admin.id,
        members: {
          create: [
            { userId: manager.id, role: TeamRole.MANAGER },
            { userId: member.id, role: TeamRole.MEMBER },
          ],
        },
        invitations: {
          create: [
            {
              inviterId: admin.id,
              inviteeId: pending.id,
              status: TeamInvitationStatus.PENDING,
            },
            {
              inviterId: admin.id,
              inviteeId: refused.id,
              status: TeamInvitationStatus.REFUSED,
              respondedAt: new Date(),
            },
          ],
        },
      },
      select: { id: true, name: true },
    });
    teamId = team.id;
    const otherTeam = await prisma.team.create({
      data: {
        name: `Other team ${suffix}`,
        adminId: otherAdmin.id,
        createdById: otherAdmin.id,
        members: { create: { userId: outsider.id, role: TeamRole.MANAGER } },
      },
    });
    otherTeamId = otherTeam.id;

    await prisma.teamMembershipHistory.create({
      data: {
        teamId: team.id,
        teamName: team.name,
        teamDescription: null,
        userId: formerMember.id,
        previousRole: TeamRole.MEMBER,
        joinedAt: new Date(Date.now() - 60_000),
        endedReason: TeamMembershipEndReason.LEFT,
      },
    });
    const teamPath = `/api/teams/${team.id}`;

    const adminDetails = await get(teamPath, admin.id);
    assert.equal(adminDetails.status, 200);
    assert.equal(adminDetails.body.isTeamAdmin, true);
    assert.equal(adminDetails.body.role, null);
    assert.equal(adminDetails.body.joinedAt, null);
    assert.equal(adminDetails.body.permissions.canEditTeam, true);
    assert.equal(adminDetails.body.permissions.canAssignRoles, true);
    assert.equal(adminDetails.body.memberCount, 3);
    assert.deepEqual(adminDetails.body.admin, {
      userId: admin.id,
      username: `access_admin_${suffix}`,
      email: admin.email,
      avatarUrl: "/avatars/default.svg",
    });

    const managerDetails = await get(teamPath, manager.id);
    assert.equal(managerDetails.status, 200);
    assert.equal(managerDetails.body.isTeamAdmin, false);
    assert.equal(managerDetails.body.role, TeamRole.MANAGER);
    assert.equal(managerDetails.body.admin.email, admin.email);
    assert.equal(managerDetails.body.permissions.canInvite, true);
    assert.equal(managerDetails.body.permissions.canEditTeam, false);

    const memberDetails = await get(teamPath, member.id);
    assert.equal(memberDetails.status, 200);
    assert.equal(memberDetails.body.role, TeamRole.MEMBER);
    assert.ok(!Object.hasOwn(memberDetails.body.admin, "email"));
    assert.equal(
      Object.values(memberDetails.body.permissions).some(Boolean),
      false,
    );

    for (const deniedUser of [
      pending,
      refused,
      outsider,
      otherAdmin,
      formerMember,
    ]) {
      const details = await get(teamPath, deniedUser.id);
      assert.equal(details.status, 403);

      const members = await get(`${teamPath}/members`, deniedUser.id);
      assert.equal(members.status, 403);
    }

    for (const allowedUser of [admin, manager, member]) {
      const members = await get(`${teamPath}/members`, allowedUser.id);
      assert.equal(members.status, 200);
      assert.equal(members.body.members.length, 2);
      for (const listedMember of members.body.members) {
        if (allowedUser.id === member.id) {
          assert.ok(!Object.hasOwn(listedMember, "email"));
        } else {
          assert.equal(listedMember.email, listedMember.userId === manager.id ? manager.email : member.email);
        }
      }
    }

    for (const user of [admin, manager, member]) {
      const teams = await get("/api/teams", user.id);
      const listedTeam = teams.body.teams.find(
        (listed: { id: string }) => listed.id === team.id,
      );
      assert.ok(listedTeam);
      assert.equal(listedTeam.isTeamAdmin, user.id === admin.id);
      assert.equal(listedTeam.memberCount, 3);
      assert.deepEqual(
        listedTeam.memberPreviews.map(
          (preview: { userId: string }) => preview.userId,
        ),
        [admin.id, manager.id, member.id],
      );
    }

    for (const user of [
      pending,
      refused,
      outsider,
      otherAdmin,
      formerMember,
    ]) {
      const teams = await get("/api/teams", user.id);
      assert.equal(
        teams.body.teams.some((listed: { id: string }) => listed.id === team.id),
        false,
      );
    }

    await prisma.teamMember.update({
      where: { teamId_userId: { teamId: team.id, userId: manager.id } },
      data: { role: TeamRole.MEMBER },
    });
    const afterDemotion = await get(`${teamPath}/members`, manager.id);
    assert.equal(afterDemotion.status, 200);
    assert.ok(afterDemotion.body.members.every((row: object) => !Object.hasOwn(row, "email")));
    const demotedDetails = await get(teamPath, manager.id);
    assert.equal(demotedDetails.status, 200);
    assert.ok(!Object.hasOwn(demotedDetails.body.admin, "email"));
  } finally {
    try {
      if (otherTeamId) await prisma.team.delete({ where: { id: otherTeamId } });
      if (teamId) {
        await prisma.teamMembershipHistory.deleteMany({ where: { teamId } });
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
