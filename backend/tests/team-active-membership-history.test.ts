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

const jwtSecret = "active-team-history-test-secret";
process.env.JWT_SECRET = jwtSecret;

type ApiResult = {
  status: number;
  body: any;
};

test("active team lists stay separate from ended membership history", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const userIds: string[] = [];
  const teamIds: string[] = [];
  const server = createServer(app);

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();
  assert(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  async function request(
    method: string,
    path: string,
    userId: string,
    body?: object,
  ): Promise<ApiResult> {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        cookie: `token=${jwt.sign({ userId }, jwtSecret)}`,
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await response.text();

    return {
      status: response.status,
      body: text ? JSON.parse(text) : undefined,
    };
  }

  async function createUser(
    label: string,
    globalRole: GlobalRole = GlobalRole.USER,
  ) {
    const user = await prisma.user.create({
      data: {
        username: `${label}_${suffix}`,
        email: `${label}_${suffix}@test.local`,
        globalRole,
      },
      select: { id: true, username: true },
    });
    userIds.push(user.id);
    return user;
  }

  async function createTeam(
    label: string,
    adminId: string,
    membership?: { userId: string; role: TeamRole },
  ) {
    const team = await prisma.team.create({
      data: {
        name: `${label} ${suffix}`,
        description: `${label} description`,
        createdById: adminId,
        adminId,
        ...(membership
          ? { members: { create: membership } }
          : {}),
      },
      select: {
        id: true,
        name: true,
        description: true,
      },
    });
    teamIds.push(team.id);
    return team;
  }

  function teamIdsFrom(result: ApiResult) {
    return result.body.teams
      .map((team: { id: string }) => team.id)
      .sort();
  }

  try {
    const subject = await createUser("active_subject", GlobalRole.ADMIN);
    const otherAdmin = await createUser("active_other_admin", GlobalRole.ADMIN);
    const otherMember = await createUser("active_other_member");

    const administeredTeam = await createTeam(
      "Administered team",
      subject.id,
    );
    const managedTeam = await createTeam("Managed team", otherAdmin.id, {
      userId: subject.id,
      role: TeamRole.MANAGER,
    });
    const memberTeam = await createTeam("Member team", otherAdmin.id, {
      userId: subject.id,
      role: TeamRole.MEMBER,
    });
    const formerTeam = await createTeam("Former team", otherAdmin.id);
    const pendingTeam = await createTeam("Pending team", otherAdmin.id);
    const refusedTeam = await createTeam("Refused team", otherAdmin.id);
    const unrelatedTeam = await createTeam("Unrelated team", otherAdmin.id);

    await prisma.teamMember.create({
      data: { teamId: memberTeam.id, userId: otherMember.id },
    });

    const removedMemberTask = await prisma.task.create({
      data: {
        title: `Task before removal ${suffix}`,
        teamId: memberTeam.id,
        assigneeId: subject.id,
        createdById: otherAdmin.id,
        status: "IN_PROGRESS",
      },
    });
    const otherTeamTask = await prisma.task.create({
      data: {
        title: `Task in another team ${suffix}`,
        teamId: managedTeam.id,
        assigneeId: subject.id,
        createdById: otherAdmin.id,
      },
    });
    const otherMemberTask = await prisma.task.create({
      data: {
        title: `Another member's task ${suffix}`,
        teamId: memberTeam.id,
        assigneeId: otherMember.id,
        createdById: otherAdmin.id,
      },
    });

    await prisma.teamMembershipHistory.create({
      data: {
        teamId: formerTeam.id,
        teamName: formerTeam.name,
        teamDescription: formerTeam.description,
        userId: subject.id,
        previousRole: TeamRole.MEMBER,
        joinedAt: new Date("2026-01-01T10:00:00.000Z"),
        endedAt: new Date("2026-02-01T10:00:00.000Z"),
        endedReason: TeamMembershipEndReason.LEFT,
      },
    });

    await prisma.teamInvitation.createMany({
      data: [
        {
          teamId: pendingTeam.id,
          inviterId: otherAdmin.id,
          inviteeId: subject.id,
          status: TeamInvitationStatus.PENDING,
        },
        {
          teamId: refusedTeam.id,
          inviterId: otherAdmin.id,
          inviteeId: subject.id,
          status: TeamInvitationStatus.REFUSED,
          respondedAt: new Date(),
        },
      ],
    });

    const expectedActiveIds = [
      administeredTeam.id,
      managedTeam.id,
      memberTeam.id,
    ].sort();

    const initialTeams = await request("GET", "/api/teams", subject.id);
    assert.equal(initialTeams.status, 200);
    assert.deepEqual(teamIdsFrom(initialTeams), expectedActiveIds);
    assert.equal(teamIdsFrom(initialTeams).includes(unrelatedTeam.id), false);

    const initialHistory = await request(
      "GET",
      "/api/teams/history",
      subject.id,
    );
    assert.equal(initialHistory.status, 200);
    assert.deepEqual(
      initialHistory.body.history.map(
        (period: { team: { id: string } }) => period.team.id,
      ),
      [formerTeam.id],
    );

    const removeResponse = await request(
      "DELETE",
      `/api/teams/${memberTeam.id}/members/${subject.id}`,
      otherAdmin.id,
    );
    assert.equal(removeResponse.status, 204);

    const [membershipAfterRemoval, invitationAfterRemoval] =
      await prisma.$transaction([
        prisma.teamMember.findUnique({
          where: {
            teamId_userId: {
              teamId: memberTeam.id,
              userId: subject.id,
            },
          },
        }),
        prisma.teamInvitation.findUnique({
          where: {
            teamId_inviteeId: {
              teamId: memberTeam.id,
              inviteeId: subject.id,
            },
          },
        }),
      ]);
    assert.equal(membershipAfterRemoval, null);
    assert.equal(invitationAfterRemoval, null);
    const taskAfterRemoval = await prisma.task.findUniqueOrThrow({
      where: { id: removedMemberTask.id },
    });
    assert.equal(taskAfterRemoval.assigneeId, null);
    assert.equal(taskAfterRemoval.teamId, memberTeam.id);
    assert.equal(taskAfterRemoval.title, removedMemberTask.title);
    assert.equal(taskAfterRemoval.status, "IN_PROGRESS");
    assert.equal(taskAfterRemoval.createdById, otherAdmin.id);
    assert.equal(
      (await prisma.task.findUniqueOrThrow({ where: { id: otherTeamTask.id } }))
        .assigneeId,
      subject.id,
    );
    assert.equal(
      (await prisma.task.findUniqueOrThrow({ where: { id: otherMemberTask.id } }))
        .assigneeId,
      otherMember.id,
    );

    const teamsAfterRemoval = await request("GET", "/api/teams", subject.id);
    assert.equal(teamsAfterRemoval.status, 200);
    assert.deepEqual(
      teamIdsFrom(teamsAfterRemoval),
      [administeredTeam.id, managedTeam.id].sort(),
    );

    const historyAfterRemoval = await request(
      "GET",
      "/api/teams/history",
      subject.id,
    );
    const removedPeriod = historyAfterRemoval.body.history.find(
      (period: { team: { id: string } }) => period.team.id === memberTeam.id,
    );
    assert.ok(removedPeriod);
    assert.equal(removedPeriod.previousRole, TeamRole.MEMBER);
    assert.equal(removedPeriod.endedReason, TeamMembershipEndReason.REMOVED);
    assert.equal(removedPeriod.endedBy.userId, otherAdmin.id);

    const firstReinvitation = await request(
      "POST",
      `/api/teams/${memberTeam.id}/invitations`,
      otherAdmin.id,
      { inviteeId: subject.id },
    );
    assert.equal(firstReinvitation.status, 201);

    const firstAcceptance = await request(
      "PATCH",
      `/api/team-invitations/${firstReinvitation.body.id}/accept`,
      subject.id,
    );
    assert.equal(firstAcceptance.status, 200);

    const leavingMemberTask = await prisma.task.create({
      data: {
        title: `Task before leaving ${suffix}`,
        teamId: memberTeam.id,
        assigneeId: subject.id,
        createdById: otherAdmin.id,
      },
    });

    const teamsAfterAcceptance = await request(
      "GET",
      "/api/teams",
      subject.id,
    );
    assert.deepEqual(teamIdsFrom(teamsAfterAcceptance), expectedActiveIds);

    const historyWhileActive = await request(
      "GET",
      "/api/teams/history",
      subject.id,
    );
    assert.equal(
      historyWhileActive.body.history.filter(
        (period: { team: { id: string } }) => period.team.id === memberTeam.id,
      ).length,
      1,
    );

    const leaveResponse = await request(
      "DELETE",
      `/api/teams/${memberTeam.id}/members/me`,
      subject.id,
    );
    assert.equal(leaveResponse.status, 204);

    const [membershipAfterLeave, invitationAfterLeave] =
      await prisma.$transaction([
        prisma.teamMember.findUnique({
          where: {
            teamId_userId: {
              teamId: memberTeam.id,
              userId: subject.id,
            },
          },
        }),
        prisma.teamInvitation.findUnique({
          where: {
            teamId_inviteeId: {
              teamId: memberTeam.id,
              inviteeId: subject.id,
            },
          },
        }),
      ]);
    assert.equal(membershipAfterLeave, null);
    assert.equal(invitationAfterLeave, null);
    assert.equal(
      (await prisma.task.findUniqueOrThrow({ where: { id: leavingMemberTask.id } }))
        .assigneeId,
      null,
    );
    assert.equal(
      (await prisma.task.findUniqueOrThrow({ where: { id: otherTeamTask.id } }))
        .assigneeId,
      subject.id,
    );
    assert.equal(
      (await prisma.task.findUniqueOrThrow({ where: { id: otherMemberTask.id } }))
        .assigneeId,
      otherMember.id,
    );

    const historyAfterLeave = await request(
      "GET",
      "/api/teams/history",
      subject.id,
    );
    assert.deepEqual(
      historyAfterLeave.body.history
        .filter(
          (period: { team: { id: string } }) => period.team.id === memberTeam.id,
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

    const secondReinvitation = await request(
      "POST",
      `/api/teams/${memberTeam.id}/invitations`,
      otherAdmin.id,
      { inviteeId: subject.id },
    );
    assert.equal(secondReinvitation.status, 201);
    assert.equal(
      secondReinvitation.body.status,
      TeamInvitationStatus.PENDING,
    );
    assert.notEqual(
      secondReinvitation.body.id,
      firstReinvitation.body.id,
    );

    const secondAcceptance = await request(
      "PATCH",
      `/api/team-invitations/${secondReinvitation.body.id}/accept`,
      subject.id,
    );
    assert.equal(secondAcceptance.status, 200);
    assert.equal(
      secondAcceptance.body.status,
      TeamInvitationStatus.ACCEPTED,
    );

    const rejoinedMembership = await prisma.teamMember.findUnique({
      where: {
        teamId_userId: {
          teamId: memberTeam.id,
          userId: subject.id,
        },
      },
    });
    assert.equal(rejoinedMembership?.role, TeamRole.MEMBER);

    const rejoinedTeam = await request(
      "GET",
      `/api/teams/${memberTeam.id}`,
      subject.id,
    );
    assert.equal(rejoinedTeam.status, 200);

    const finalTeams = await request("GET", "/api/teams", subject.id);
    assert.deepEqual(teamIdsFrom(finalTeams), expectedActiveIds);

    const finalHistory = await request(
      "GET",
      "/api/teams/history",
      subject.id,
    );
    assert.equal(
      finalHistory.body.history.filter(
        (period: { team: { id: string } }) => period.team.id === memberTeam.id,
      ).length,
      2,
    );
  } finally {
    try {
      if (teamIds.length > 0) {
        await prisma.teamMembershipHistory.deleteMany({
          where: { teamId: { in: teamIds } },
        });
        await prisma.team.deleteMany({
          where: { id: { in: teamIds } },
        });
      }

      if (userIds.length > 0) {
        await prisma.user.deleteMany({
          where: { id: { in: userIds } },
        });
      }
    } finally {
      await prisma.$disconnect();
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  }
});
