import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import jwt from "jsonwebtoken";
import app from "../src/app";
import {
  GlobalRole,
  TeamMembershipEndReason,
  TeamRole,
} from "../src/generated/prisma/enums";
import { prisma } from "../src/utils/prisma";

const testJwtSecret = "team-membership-test-secret";
process.env.JWT_SECRET = testJwtSecret;

type TestUser = {
  id: string;
  username: string;
  email: string;
  globalRole: GlobalRole;
};

async function createUser(
  label: string,
  suffix: string,
  globalRole: GlobalRole = GlobalRole.USER,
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
      email: true,
      globalRole: true,
    },
  });
}

test("team membership API respects team roles", async () => {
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
    userId?: string,
    body?: object,
  ) {
    const token = userId
      ? jwt.sign({ userId }, testJwtSecret, { expiresIn: "5m" })
      : undefined;

    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(token ? { cookie: `token=${token}` } : {}),
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    const text = await response.text();
    let responseBody: unknown;

    if (text) {
      try {
        responseBody = JSON.parse(text);
      } catch {
        responseBody = text;
      }
    }

    return {
      status: response.status,
      body: responseBody as any,
    };
  }

  try {
    const teamAdmin = await createUser("admin", suffix, GlobalRole.ADMIN);
    const manager = await createUser("manager", suffix);
    const member = await createUser("member", suffix);
    const newMember = await createUser("new_member", suffix);
    const outsider = await createUser("outsider", suffix);
    const secondMember = await createUser("second_member", suffix);
    users.push(teamAdmin, manager, member, newMember, outsider, secondMember);

    const team = await prisma.team.create({
      data: {
        name: `Membership test ${suffix}`,
        createdById: teamAdmin.id,
        adminId: teamAdmin.id,
      },
      select: { id: true },
    });
    teamId = team.id;

    await prisma.teamMember.createMany({
      data: [
        { teamId, userId: manager.id, role: TeamRole.MANAGER },
        { teamId, userId: member.id, role: TeamRole.MEMBER },
        { teamId, userId: secondMember.id, role: TeamRole.MEMBER },
      ],
    });

    const membersPath = `/api/teams/${teamId}/members`;

    const noAuth = await request("GET", membersPath);
    assert.equal(noAuth.status, 401);

    const invalidTokenResponse = await fetch(`${baseUrl}${membersPath}`, {
      headers: { cookie: "token=invalid-token" },
    });
    assert.equal(invalidTokenResponse.status, 401);

    const deletedUser = await createUser("deleted", suffix);
    await prisma.user.delete({ where: { id: deletedUser.id } });

    const deletedUserResponse = await request(
      "GET",
      "/api/teams",
      deletedUser.id,
    );
    assert.equal(deletedUserResponse.status, 401);

    const unauthenticatedDirectory = await request(
      "GET",
      "/api/teams/directory",
    );
    assert.equal(unauthenticatedDirectory.status, 401);

    const obsoleteDirectory = await request(
      "GET",
      "/api/teams/directory",
      member.id,
    );
    assert.equal(obsoleteDirectory.status, 404);
    assert.equal(
      obsoleteDirectory.body.message,
      "Team directory is no longer available",
    );

    const list = await request("GET", membersPath, member.id);
    assert.equal(list.status, 200);
    assert.equal(list.body.members.length, 3);

    const secondMemberList = await request("GET", membersPath, secondMember.id);
    assert.equal(secondMemberList.status, 200);

    const secondMemberCreate = await request("POST", "/api/teams", secondMember.id, {
      name: "Member team",
    });
    assert.equal(secondMemberCreate.status, 403);

    const outsiderList = await request("GET", membersPath, outsider.id);
    assert.equal(outsiderList.status, 403);

    const invalidTeamId = await request(
      "GET",
      "/api/teams/not-a-uuid/members",
      teamAdmin.id,
    );
    assert.equal(invalidTeamId.status, 400);

    const removedDirectAdd = await request("POST", membersPath, teamAdmin.id, {
      username: newMember.username,
    });
    assert.equal(removedDirectAdd.status, 404);

    const membershipBeforeInvitation = await prisma.teamMember.findUnique({
      where: {
        teamId_userId: {
          teamId,
          userId: newMember.id,
        },
      },
    });
    assert.equal(membershipBeforeInvitation, null);

    const sentInvitation = await request(
      "POST",
      `/api/teams/${teamId}/invitations`,
      manager.id,
      { inviteeId: newMember.id },
    );
    assert.equal(sentInvitation.status, 201);

    const membershipBeforeAcceptance = await prisma.teamMember.findUnique({
      where: {
        teamId_userId: {
          teamId,
          userId: newMember.id,
        },
      },
    });
    assert.equal(membershipBeforeAcceptance, null);

    const acceptedInvitation = await request(
      "PATCH",
      `/api/team-invitations/${sentInvitation.body.id}/accept`,
      newMember.id,
    );
    assert.equal(acceptedInvitation.status, 200);
    assert.equal(acceptedInvitation.body.status, "ACCEPTED");

    const memberPath = `${membersPath}/${newMember.id}`;
    const promoted = await request("PATCH", memberPath, teamAdmin.id, {
      role: TeamRole.MANAGER,
    });
    assert.equal(promoted.status, 200);
    assert.equal(promoted.body.role, TeamRole.MANAGER);

    const managerUpdate = await request("PATCH", memberPath, manager.id, {
      role: TeamRole.MEMBER,
    });
    assert.equal(managerUpdate.status, 403);

    const rejectedLegacyRole = await request("PATCH", memberPath, teamAdmin.id, {
      role: "OWNER",
    });
    assert.equal(rejectedLegacyRole.status, 400);

    const managerRemoval = await request("DELETE", memberPath, manager.id);
    assert.equal(managerRemoval.status, 403);

    const teamAdminRemoval = await request(
      "DELETE",
      `${membersPath}/${teamAdmin.id}`,
      manager.id,
    );
    assert.equal(teamAdminRemoval.status, 403);

    const demoted = await request("PATCH", memberPath, teamAdmin.id, {
      role: TeamRole.MEMBER,
    });
    assert.equal(demoted.status, 200);

    const membershipBeforeRemoval = await prisma.teamMember.findUnique({
      where: {
        teamId_userId: {
          teamId,
          userId: newMember.id,
        },
      },
      select: {
        role: true,
        joinedAt: true,
      },
    });
    assert.ok(membershipBeforeRemoval);

    const removalStartedAt = new Date();
    const removed = await request("DELETE", memberPath, manager.id);
    const removalEndedAt = new Date();
    assert.equal(removed.status, 204);

    const removalHistory = await prisma.teamMembershipHistory.findFirst({
      where: {
        teamId,
        userId: newMember.id,
      },
      include: {
        endedBy: {
          select: {
            id: true,
            username: true,
          },
        },
      },
    });
    assert.ok(removalHistory);
    assert.equal(
      removalHistory.endedReason,
      TeamMembershipEndReason.REMOVED,
    );
    assert.equal(removalHistory.endedById, manager.id);
    assert.deepEqual(removalHistory.endedBy, {
      id: manager.id,
      username: manager.username,
    });
    assert.equal(removalHistory.previousRole, membershipBeforeRemoval.role);
    assert.deepEqual(removalHistory.joinedAt, membershipBeforeRemoval.joinedAt);
    assert.ok(removalHistory.endedAt >= removalStartedAt);
    assert.ok(removalHistory.endedAt <= removalEndedAt);

    const removedInvitation = await prisma.teamInvitation.findUnique({
      where: {
        teamId_inviteeId: {
          teamId,
          inviteeId: newMember.id,
        },
      },
    });
    assert.equal(removedInvitation, null);
    assert.equal(
      await prisma.teamMember.findUnique({
        where: {
          teamId_userId: {
            teamId,
            userId: newMember.id,
          },
        },
      }),
      null,
    );

    const reinvited = await request(
      "POST",
      `/api/teams/${teamId}/invitations`,
      manager.id,
      { inviteeId: newMember.id },
    );
    assert.equal(reinvited.status, 201);
    assert.equal(reinvited.body.status, "PENDING");
    assert.notEqual(reinvited.body.id, sentInvitation.body.id);

    const acceptedReinvitation = await request(
      "PATCH",
      `/api/team-invitations/${reinvited.body.id}/accept`,
      newMember.id,
    );
    assert.equal(acceptedReinvitation.status, 200);
    assert.equal(acceptedReinvitation.body.status, "ACCEPTED");

    const rejoinedMembership = await prisma.teamMember.findUnique({
      where: {
        teamId_userId: {
          teamId,
          userId: newMember.id,
        },
      },
    });
    assert.ok(rejoinedMembership);
    assert.equal(rejoinedMembership.role, TeamRole.MEMBER);

    const rejoinedTeamAccess = await request(
      "GET",
      `/api/teams/${teamId}`,
      newMember.id,
    );
    assert.equal(rejoinedTeamAccess.status, 200);

    assert.equal(
      await prisma.teamMembershipHistory.count({
        where: {
          teamId,
          userId: newMember.id,
          endedReason: TeamMembershipEndReason.REMOVED,
        },
      }),
      1,
    );

    const rejoinedMemberLeave = await request(
      "DELETE",
      `${membersPath}/me`,
      newMember.id,
    );
    assert.equal(rejoinedMemberLeave.status, 204);

    const invitationAfterLeave = await prisma.teamInvitation.findUnique({
      where: {
        teamId_inviteeId: {
          teamId,
          inviteeId: newMember.id,
        },
      },
    });
    assert.equal(invitationAfterLeave, null);

    const reinvitedAfterLeave = await request(
      "POST",
      `/api/teams/${teamId}/invitations`,
      manager.id,
      { inviteeId: newMember.id },
    );
    assert.equal(reinvitedAfterLeave.status, 201);
    assert.equal(reinvitedAfterLeave.body.status, "PENDING");

    const acceptedAfterLeave = await request(
      "PATCH",
      `/api/team-invitations/${reinvitedAfterLeave.body.id}/accept`,
      newMember.id,
    );
    assert.equal(acceptedAfterLeave.status, 200);
    assert.equal(acceptedAfterLeave.body.status, "ACCEPTED");

    const membershipAfterRejoining = await prisma.teamMember.findUnique({
      where: {
        teamId_userId: {
          teamId,
          userId: newMember.id,
        },
      },
      select: {
        role: true,
        joinedAt: true,
      },
    });
    assert.ok(membershipAfterRejoining);
    assert.equal(membershipAfterRejoining.role, TeamRole.MEMBER);
    assert.equal(
      await prisma.teamMember.count({
        where: { teamId, userId: newMember.id },
      }),
      1,
    );

    const endedMembershipPeriods =
      await prisma.teamMembershipHistory.findMany({
        where: {
          teamId,
          userId: newMember.id,
        },
        orderBy: { endedAt: "asc" },
      });
    assert.deepEqual(
      endedMembershipPeriods.map((period) => period.endedReason),
      [
        TeamMembershipEndReason.REMOVED,
        TeamMembershipEndReason.LEFT,
      ],
    );
    assert.deepEqual(
      endedMembershipPeriods.map((period) => period.previousRole),
      [TeamRole.MEMBER, TeamRole.MEMBER],
    );
    assert.deepEqual(
      endedMembershipPeriods[1]?.joinedAt,
      rejoinedMembership.joinedAt,
    );

    const teamsAfterRejoining = await request(
      "GET",
      "/api/teams",
      newMember.id,
    );
    assert.equal(teamsAfterRejoining.status, 200);
    assert.equal(
      teamsAfterRejoining.body.teams.filter(
        (currentTeam: { id: string }) => currentTeam.id === teamId,
      ).length,
      1,
    );

    const historyAfterRejoining = await request(
      "GET",
      "/api/teams/history",
      newMember.id,
    );
    assert.equal(historyAfterRejoining.status, 200);
    assert.deepEqual(
      historyAfterRejoining.body.history
        .filter(
          (period: { team: { id: string } }) => period.team.id === teamId,
        )
        .map((period: { endedReason: TeamMembershipEndReason }) =>
          period.endedReason
        )
        .sort(),
      [
        TeamMembershipEndReason.LEFT,
        TeamMembershipEndReason.REMOVED,
      ].sort(),
    );

    const acceptLatestInvitationTwice = await request(
      "PATCH",
      `/api/team-invitations/${reinvitedAfterLeave.body.id}/accept`,
      newMember.id,
    );
    assert.equal(acceptLatestInvitationTwice.status, 409);
    assert.equal(
      await prisma.teamMember.count({
        where: { teamId, userId: newMember.id },
      }),
      1,
    );

    const adminLeave = await request(
      "DELETE",
      `${membersPath}/me`,
      teamAdmin.id,
    );
    assert.equal(adminLeave.status, 403);

    const removedLegacyAdminRoute = await request(
      "PATCH",
      `/api/teams/${teamId}/owner`,
      teamAdmin.id,
      { userId: manager.id },
    );
    assert.equal(removedLegacyAdminRoute.status, 404);

    const membershipsBeforeLeaving = await prisma.teamMember.findMany({
      where: {
        teamId,
        userId: { in: [manager.id, member.id, secondMember.id] },
      },
      select: {
        userId: true,
        role: true,
        joinedAt: true,
      },
    });
    const membershipBeforeLeavingByUserId = new Map(
      membershipsBeforeLeaving.map((currentMembership) => [
        currentMembership.userId,
        currentMembership,
      ]),
    );

    const leaveStartedAt = new Date();

    const managerLeave = await request(
      "DELETE",
      `${membersPath}/me`,
      manager.id,
    );
    assert.equal(managerLeave.status, 204);

    const memberLeave = await request(
      "DELETE",
      `${membersPath}/me`,
      member.id,
    );
    assert.equal(memberLeave.status, 204);

    const secondMemberLeave = await request(
      "DELETE",
      `${membersPath}/me`,
      secondMember.id,
    );
    assert.equal(secondMemberLeave.status, 204);

    const leaveAlerts = await prisma.notification.findMany({
      where: {
        recipientId: teamAdmin.id,
        eventType: "TEAM_MEMBER_LEFT",
        actorId: { in: [manager.id, secondMember.id] },
      },
      select: { actorId: true },
    });
    assert.deepEqual(
      new Set(leaveAlerts.map((alert) => alert.actorId)),
      new Set([manager.id, secondMember.id]),
    );

    const leaveEndedAt = new Date();

    const membership = await prisma.teamMember.findUnique({
      where: {
        teamId_userId: {
          teamId,
          userId: member.id,
        },
      },
    });
    assert.equal(membership, null);

    const leftHistories = await prisma.teamMembershipHistory.findMany({
      where: {
        teamId,
        userId: { in: [manager.id, member.id, secondMember.id] },
        endedReason: TeamMembershipEndReason.LEFT,
      },
      include: {
        endedBy: {
          select: { id: true },
        },
      },
    });
    assert.equal(leftHistories.length, 3);

    for (const leftHistory of leftHistories) {
      const previousMembership = membershipBeforeLeavingByUserId.get(
        leftHistory.userId,
      );
      assert.ok(previousMembership);
      assert.equal(leftHistory.endedById, null);
      assert.equal(leftHistory.endedBy, null);
      assert.equal(leftHistory.previousRole, previousMembership.role);
      assert.deepEqual(leftHistory.joinedAt, previousMembership.joinedAt);
      assert.ok(leftHistory.endedAt >= leaveStartedAt);
      assert.ok(leftHistory.endedAt <= leaveEndedAt);
    }
  } finally {
    if (teamId) {
      await prisma.teamMembershipHistory.deleteMany({ where: { teamId } });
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
