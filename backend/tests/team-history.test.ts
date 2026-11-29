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

const jwtSecret = "team-history-test-secret";
process.env.JWT_SECRET = jwtSecret;

test("team history returns only the current user's ended memberships", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const userIds: string[] = [];
  const teamIds: string[] = [];
  const server = createServer(app);

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

  const address = server.address();
  assert(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;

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
      select: {
        id: true,
        username: true,
      },
    });

    userIds.push(user.id);
    return user;
  }

  async function get(path: string, userId?: string) {
    const response = await fetch(`${baseUrl}${path}`, {
      headers: userId
        ? {
            cookie: `token=${jwt.sign({ userId }, jwtSecret)}`,
          }
        : undefined,
    });
    const text = await response.text();

    return {
      status: response.status,
      body: text ? JSON.parse(text) : undefined,
    };
  }

  async function remove(path: string, userId: string) {
    return fetch(`${baseUrl}${path}`, {
      method: "DELETE",
      headers: {
        cookie: `token=${jwt.sign({ userId }, jwtSecret)}`,
      },
    });
  }

  try {
    const firstAdmin = await createUser("history_admin_one", GlobalRole.ADMIN);
    const secondAdmin = await createUser("history_admin_two", GlobalRole.ADMIN);
    const formerMember = await createUser("history_former");
    const otherFormerMember = await createUser("history_other_former");
    const activeMember = await createUser("history_active");
    const remover = await createUser("history_remover");

    const firstTeam = await prisma.team.create({
      data: {
        name: `History first ${suffix}`,
        description: "First previous team",
        createdById: firstAdmin.id,
        adminId: firstAdmin.id,
        members: {
          create: {
            userId: activeMember.id,
            role: TeamRole.MEMBER,
          },
        },
      },
      select: { id: true, name: true, description: true },
    });
    teamIds.push(firstTeam.id);

    const secondTeam = await prisma.team.create({
      data: {
        name: `History second ${suffix}`,
        description: "Second previous team",
        createdById: secondAdmin.id,
        adminId: secondAdmin.id,
        members: {
          create: {
            userId: remover.id,
            role: TeamRole.MANAGER,
          },
        },
      },
      select: { id: true, name: true, description: true },
    });
    teamIds.push(secondTeam.id);

    const firstJoinedAt = new Date("2026-01-01T10:00:00.000Z");
    const firstEndedAt = new Date("2026-02-01T10:00:00.000Z");
    const secondJoinedAt = new Date("2026-03-01T10:00:00.000Z");
    const secondEndedAt = new Date("2026-04-01T10:00:00.000Z");

    await prisma.teamMembershipHistory.createMany({
      data: [
        {
          teamId: firstTeam.id,
          teamName: firstTeam.name,
          teamDescription: firstTeam.description,
          userId: formerMember.id,
          previousRole: TeamRole.MEMBER,
          joinedAt: firstJoinedAt,
          endedAt: firstEndedAt,
          endedReason: TeamMembershipEndReason.LEFT,
        },
        {
          teamId: secondTeam.id,
          teamName: secondTeam.name,
          teamDescription: secondTeam.description,
          userId: formerMember.id,
          previousRole: TeamRole.MANAGER,
          joinedAt: secondJoinedAt,
          endedAt: secondEndedAt,
          endedReason: TeamMembershipEndReason.REMOVED,
          endedById: remover.id,
        },
        {
          teamId: firstTeam.id,
          teamName: firstTeam.name,
          teamDescription: firstTeam.description,
          userId: otherFormerMember.id,
          previousRole: TeamRole.MEMBER,
          joinedAt: firstJoinedAt,
          endedAt: secondEndedAt,
          endedReason: TeamMembershipEndReason.REMOVED,
          endedById: firstAdmin.id,
        },
      ],
    });

    const unauthenticated = await get("/api/teams/history");
    assert.equal(unauthenticated.status, 401);

    const response = await get("/api/teams/history", formerMember.id);
    assert.equal(response.status, 200);
    assert.equal(response.body.history.length, 2);

    const [removedPeriod, leftPeriod] = response.body.history;
    assert.deepEqual(removedPeriod, {
      id: removedPeriod.id,
      previousRole: TeamRole.MANAGER,
      joinedAt: secondJoinedAt.toISOString(),
      endedAt: secondEndedAt.toISOString(),
      endedReason: TeamMembershipEndReason.REMOVED,
      team: {
        id: secondTeam.id,
        name: secondTeam.name,
        description: secondTeam.description,
        isDeleted: false,
      },
      endedBy: {
        userId: remover.id,
        username: remover.username,
        avatarUrl: "/avatars/default.svg",
      },
    });
    assert.deepEqual(leftPeriod, {
      id: leftPeriod.id,
      previousRole: TeamRole.MEMBER,
      joinedAt: firstJoinedAt.toISOString(),
      endedAt: firstEndedAt.toISOString(),
      endedReason: TeamMembershipEndReason.LEFT,
      team: {
        id: firstTeam.id,
        name: firstTeam.name,
        description: firstTeam.description,
        isDeleted: false,
      },
      endedBy: null,
    });

    const activeHistory = await get("/api/teams/history", activeMember.id);
    assert.equal(activeHistory.status, 200);
    assert.deepEqual(activeHistory.body, { history: [] });

    const otherHistory = await get(
      "/api/teams/history",
      otherFormerMember.id,
    );
    assert.equal(otherHistory.status, 200);
    assert.equal(otherHistory.body.history.length, 1);
    assert.equal(otherHistory.body.history[0].team.id, firstTeam.id);

    const formerMemberTeamAccess = await get(
      `/api/teams/${firstTeam.id}`,
      formerMember.id,
    );
    assert.equal(formerMemberTeamAccess.status, 403);

    const deleteTeamResponse = await remove(
      `/api/teams/${firstTeam.id}`,
      firstAdmin.id,
    );
    assert.equal(deleteTeamResponse.status, 204);
    assert.equal(
      await prisma.teamMembershipHistory.count({
        where: { teamId: firstTeam.id },
      }),
      2,
    );

    const historyAfterTeamDeletion = await get(
      "/api/teams/history",
      formerMember.id,
    );
    assert.equal(historyAfterTeamDeletion.status, 200);
    const deletedTeamPeriod = historyAfterTeamDeletion.body.history.find(
      (period: { team: { id: string } }) =>
        period.team.id === firstTeam.id,
    );
    assert.ok(deletedTeamPeriod);
    assert.deepEqual(deletedTeamPeriod.team, {
      id: firstTeam.id,
      name: firstTeam.name,
      description: firstTeam.description,
      isDeleted: true,
    });

    const activeTeamPeriod = historyAfterTeamDeletion.body.history.find(
      (period: { team: { id: string } }) =>
        period.team.id === secondTeam.id,
    );
    assert.ok(activeTeamPeriod);
    assert.equal(activeTeamPeriod.team.isDeleted, false);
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
