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
import {
  removeTeamMemberService,
  TeamMemberRemovalDeniedError,
  TeamMemberNotFoundError,
  updateTeamMemberRoleService,
} from "../src/services/team.service";
import { prisma } from "../src/utils/prisma";

const jwtSecret = "team-member-removal-test-secret";
process.env.JWT_SECRET = jwtSecret;

test("admins remove managers and members while managers remove members only", async () => {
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
      select: { id: true, username: true },
    });

    userIds.push(user.id);
    return user;
  }

  async function remove(actorId: string, targetId: string) {
    return fetch(`${baseUrl}/api/teams/${teamId}/members/${targetId}`, {
      method: "DELETE",
      headers: {
        cookie: `token=${jwt.sign({ userId: actorId }, jwtSecret)}`,
      },
    });
  }

  async function getTeam(userId: string) {
    return fetch(`${baseUrl}/api/teams/${teamId}`, {
      headers: {
        cookie: `token=${jwt.sign({ userId }, jwtSecret)}`,
      },
    });
  }

  try {
    const admin = await createUser("removal_admin", GlobalRole.ADMIN);
    const otherAdmin = await createUser("removal_other_admin", GlobalRole.ADMIN);
    const manager = await createUser("removal_manager");
    const otherManager = await createUser("removal_other_manager");
    const member = await createUser("removal_member");
    const otherMember = await createUser("removal_other_member");
    const finalMember = await createUser("removal_final_member");
    const outsider = await createUser("removal_outsider");

    const team = await prisma.team.create({
      data: {
        name: `Member removal ${suffix}`,
        createdById: admin.id,
        adminId: admin.id,
        members: {
          create: [
            { userId: manager.id, role: TeamRole.MANAGER },
            { userId: otherManager.id, role: TeamRole.MANAGER },
            { userId: member.id, role: TeamRole.MEMBER },
            { userId: otherMember.id, role: TeamRole.MEMBER },
            { userId: finalMember.id, role: TeamRole.MEMBER },
            { userId: otherAdmin.id, role: TeamRole.MEMBER },
          ],
        },
      },
      select: { id: true },
    });
    teamId = team.id;

    const initialMemberships = await prisma.teamMember.findMany({
      where: { teamId: team.id },
      select: {
        userId: true,
        role: true,
        joinedAt: true,
      },
    });
    const initialMembershipByUserId = new Map(
      initialMemberships.map((membership) => [
        membership.userId,
        membership,
      ]),
    );

    const removalWindowStartedAt = new Date();

    assert.equal((await remove(manager.id, member.id)).status, 204);
    assert.equal((await getTeam(member.id)).status, 403);
    const removalAlert = await prisma.notification.findFirst({
      where: { recipientId: member.id, eventType: "TEAM_MEMBER_REMOVED" },
    });
    assert.equal(removalAlert?.actorId, manager.id);
    assert.equal(removalAlert?.targetPath, "/app/teams");

    assert.equal((await remove(manager.id, otherManager.id)).status, 403);
    assert.equal((await remove(manager.id, admin.id)).status, 403);
    assert.equal((await remove(manager.id, manager.id.toUpperCase())).status, 400);
    assert.equal((await remove(otherMember.id, finalMember.id)).status, 403);
    for (const targetId of [admin.id, finalMember.id, outsider.id, randomUUID()]) {
      const denied = await remove(outsider.id, targetId);
      assert.equal(denied.status, 404);
      assert.deepEqual(await denied.json(), { message: "Team not found" });
    }
    assert.equal((await remove(otherAdmin.id, finalMember.id)).status, 403);

    await assert.rejects(
      removeTeamMemberService(team.id, finalMember.id, otherMember.id),
      TeamMemberRemovalDeniedError,
    );

    assert.equal((await remove(admin.id, otherManager.id)).status, 204);
    assert.equal((await getTeam(otherManager.id)).status, 403);

    assert.equal((await remove(admin.id, otherMember.id.toUpperCase())).status, 204);
    assert.equal((await getTeam(otherMember.id)).status, 403);

    const removalWindowEndedAt = new Date();

    assert.equal((await remove(admin.id, admin.id)).status, 400);
    assert.equal((await remove(admin.id, outsider.id)).status, 404);

    const remainingMemberships = await prisma.teamMember.findMany({
      where: { teamId: team.id },
      select: { userId: true, role: true },
    });
    const remainingIds = new Set(
      remainingMemberships.map((membership) => membership.userId),
    );
    assert.equal(remainingIds.has(manager.id), true);
    assert.equal(remainingIds.has(finalMember.id), true);
    assert.equal(remainingIds.has(otherAdmin.id), true);
    assert.equal(remainingIds.has(member.id), false);
    assert.equal(remainingIds.has(otherManager.id), false);
    assert.equal(remainingIds.has(otherMember.id), false);

    const histories = await prisma.teamMembershipHistory.findMany({
      where: { teamId: team.id },
      orderBy: { endedAt: "asc" },
      include: {
        endedBy: {
          select: {
            id: true,
            username: true,
          },
        },
      },
    });
    assert.equal(histories.length, 3);

    for (const history of histories) {
      assert.ok(history.endedAt >= removalWindowStartedAt);
      assert.ok(history.endedAt <= removalWindowEndedAt);
    }

    const managerRemovedMember = histories.find(
      (history) => history.userId === member.id,
    );
    assert.ok(managerRemovedMember);
    assert.equal(
      managerRemovedMember.endedReason,
      TeamMembershipEndReason.REMOVED,
    );
    assert.equal(managerRemovedMember.endedById, manager.id);
    assert.deepEqual(managerRemovedMember.endedBy, manager);
    assert.equal(managerRemovedMember.previousRole, TeamRole.MEMBER);
    assert.deepEqual(
      managerRemovedMember.joinedAt,
      initialMembershipByUserId.get(member.id)?.joinedAt,
    );

    const adminRemovedManager = histories.find(
      (history) => history.userId === otherManager.id,
    );
    assert.ok(adminRemovedManager);
    assert.equal(adminRemovedManager.endedById, admin.id);
    assert.deepEqual(adminRemovedManager.endedBy, admin);
    assert.equal(adminRemovedManager.previousRole, TeamRole.MANAGER);
    assert.deepEqual(
      adminRemovedManager.joinedAt,
      initialMembershipByUserId.get(otherManager.id)?.joinedAt,
    );

    const adminRemovedMember = histories.find(
      (history) => history.userId === otherMember.id,
    );
    assert.ok(adminRemovedMember);
    assert.equal(adminRemovedMember.endedById, admin.id);
    assert.deepEqual(adminRemovedMember.endedBy, admin);
    assert.equal(adminRemovedMember.previousRole, TeamRole.MEMBER);
    assert.deepEqual(
      adminRemovedMember.joinedAt,
      initialMembershipByUserId.get(otherMember.id)?.joinedAt,
    );

    assert.equal(
      histories.some((history) => history.userId === finalMember.id),
      false,
    );

    const [promotion, removal] = await Promise.allSettled([
      updateTeamMemberRoleService(team.id, finalMember.id, admin.id, { role: TeamRole.MANAGER }),
      removeTeamMemberService(team.id, finalMember.id, manager.id),
    ]);
    const membershipKey = { teamId: team.id, userId: finalMember.id };
    const remaining = await prisma.teamMember.findUnique({
      where: { teamId_userId: membershipKey },
    });
    const history = await prisma.teamMembershipHistory.findMany({ where: membershipKey });
    if (promotion.status === "fulfilled") {
      assert.equal(removal.status, "rejected");
      assert.ok(removal.reason instanceof TeamMemberRemovalDeniedError);
      assert.equal(remaining?.role, TeamRole.MANAGER);
      assert.equal(history.length, 0);
    } else {
      assert.ok(promotion.reason instanceof TeamMemberNotFoundError);
      assert.equal(removal.status, "fulfilled");
      assert.equal(remaining, null);
      assert.deepEqual(history.map(entry => entry.previousRole), [TeamRole.MEMBER]);
    }

    const departures = await Promise.all([
      remove(otherAdmin.id, "me"),
      remove(otherAdmin.id, "me"),
      remove(admin.id, otherAdmin.id),
      remove(manager.id, otherAdmin.id),
    ]);
    const statuses = departures.map(response => response.status);
    assert.equal(statuses.filter(status => status === 204).length, 1);
    // A leave started after departure sees the account as a nonmember (403).
    assert.ok(statuses.slice(0, 2).every(status => [204, 403, 404].includes(status)));
    assert.ok(statuses.slice(2).every(status => [204, 404].includes(status)));
    assert.equal(await prisma.teamMembershipHistory.count({
      where: { teamId: team.id, userId: otherAdmin.id },
    }), 1);
  } finally {
    try {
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
