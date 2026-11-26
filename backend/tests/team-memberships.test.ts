import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import jwt from "jsonwebtoken";
import app from "../src/app";
import {
  GlobalRole,
  TaskStatus,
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
    const owner = await createUser("owner", suffix);
    const manager = await createUser("manager", suffix);
    const member = await createUser("member", suffix);
    const newMember = await createUser("new_member", suffix);
    const outsider = await createUser("outsider", suffix);
    const guest = await createUser("guest", suffix, GlobalRole.GUEST);
    users.push(owner, manager, member, newMember, outsider, guest);

    const team = await prisma.team.create({
      data: {
        name: `Membership test ${suffix}`,
        createdById: owner.id,
      },
      select: { id: true },
    });
    teamId = team.id;

    await prisma.teamMember.createMany({
      data: [
        { teamId, userId: owner.id, role: TeamRole.OWNER },
        { teamId, userId: manager.id, role: TeamRole.MANAGER },
        { teamId, userId: member.id, role: TeamRole.MEMBER },
        { teamId, userId: guest.id, role: TeamRole.MEMBER },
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

    await prisma.user.update({
      where: { id: owner.id },
      data: { avatarUrl: "/uploads/avatars/directory-owner.png" },
    });
    await prisma.task.createMany({
      data: [
        {
          title: `Open directory task ${suffix}`,
          status: TaskStatus.TODO,
          teamId,
          createdById: owner.id,
        },
        {
          title: `Finished directory task ${suffix}`,
          status: TaskStatus.DONE,
          teamId,
          createdById: owner.id,
        },
      ],
    });

    const unauthenticatedDirectory = await request(
      "GET",
      "/api/teams/directory",
    );
    assert.equal(unauthenticatedDirectory.status, 401);

    const outsiderDirectory = await request(
      "GET",
      "/api/teams/directory",
      outsider.id,
    );
    assert.equal(outsiderDirectory.status, 200);
    const outsiderTeam = outsiderDirectory.body.teams.find(
      (directoryTeam: { id: string }) => directoryTeam.id === teamId,
    );
    assert.ok(outsiderTeam);
    assert.equal(outsiderTeam.role, null);
    assert.equal(outsiderTeam.joinedAt, null);
    assert.equal(outsiderTeam.memberCount, 4);
    assert.equal(outsiderTeam.openTaskCount, 1);
    assert.equal(outsiderTeam.memberPreview.length, 4);
    assert.ok(
      outsiderTeam.memberPreview.some(
        (preview: { userId: string; avatarUrl: string | null }) =>
          preview.userId === owner.id &&
          preview.avatarUrl === "/uploads/avatars/directory-owner.png",
      ),
    );

    const memberDirectory = await request(
      "GET",
      "/api/teams/directory",
      member.id,
    );
    const memberTeam = memberDirectory.body.teams.find(
      (directoryTeam: { id: string }) => directoryTeam.id === teamId,
    );
    assert.equal(memberTeam.role, TeamRole.MEMBER);
    assert.ok(memberTeam.joinedAt);

    const list = await request("GET", membersPath, member.id);
    assert.equal(list.status, 200);
    assert.equal(list.body.members.length, 4);

    const guestList = await request("GET", membersPath, guest.id);
    assert.equal(guestList.status, 200);

    const guestCreate = await request("POST", "/api/teams", guest.id, {
      name: "Guest team",
    });
    assert.equal(guestCreate.status, 403);

    const outsiderList = await request("GET", membersPath, outsider.id);
    assert.equal(outsiderList.status, 403);

    const invalidTeamId = await request(
      "GET",
      "/api/teams/not-a-uuid/members",
      owner.id,
    );
    assert.equal(invalidTeamId.status, 400);

    const removedDirectAdd = await request("POST", membersPath, owner.id, {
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
    const promoted = await request("PATCH", memberPath, owner.id, {
      role: TeamRole.MANAGER,
    });
    assert.equal(promoted.status, 200);
    assert.equal(promoted.body.role, TeamRole.MANAGER);

    const managerUpdate = await request("PATCH", memberPath, manager.id, {
      role: TeamRole.MEMBER,
    });
    assert.equal(managerUpdate.status, 403);

    const ownerRole = await request("PATCH", memberPath, owner.id, {
      role: TeamRole.OWNER,
    });
    assert.equal(ownerRole.status, 400);

    const managerRemoval = await request("DELETE", memberPath, manager.id);
    assert.equal(managerRemoval.status, 403);

    const ownerRemoval = await request(
      "DELETE",
      `${membersPath}/${owner.id}`,
      manager.id,
    );
    assert.equal(ownerRemoval.status, 400);

    const demoted = await request("PATCH", memberPath, owner.id, {
      role: TeamRole.MEMBER,
    });
    assert.equal(demoted.status, 200);

    const removed = await request("DELETE", memberPath, manager.id);
    assert.equal(removed.status, 204);

    const ownerLeave = await request(
      "DELETE",
      `${membersPath}/me`,
      owner.id,
    );
    assert.equal(ownerLeave.status, 400);

    const ownershipPath = `/api/teams/${teamId}/owner`;

    const memberTransfer = await request(
      "PATCH",
      ownershipPath,
      member.id,
      { userId: manager.id },
    );
    assert.equal(memberTransfer.status, 403);

    const missingMemberTransfer = await request(
      "PATCH",
      ownershipPath,
      owner.id,
      { userId: outsider.id },
    );
    assert.equal(missingMemberTransfer.status, 404);

    const guestTransfer = await request(
      "PATCH",
      ownershipPath,
      owner.id,
      { userId: guest.id },
    );
    assert.equal(guestTransfer.status, 409);

    const sameOwnerTransfer = await request(
      "PATCH",
      ownershipPath,
      owner.id,
      { userId: owner.id },
    );
    assert.equal(sameOwnerTransfer.status, 409);

    const invalidTransfer = await request(
      "PATCH",
      ownershipPath,
      owner.id,
      {},
    );
    assert.equal(invalidTransfer.status, 400);

    const transferred = await request(
      "PATCH",
      ownershipPath,
      owner.id,
      { userId: manager.id },
    );
    assert.equal(transferred.status, 200);
    assert.equal(transferred.body.previousOwner.role, TeamRole.MANAGER);
    assert.equal(transferred.body.owner.role, TeamRole.OWNER);

    const transferredMemberships = await prisma.teamMember.findMany({
      where: {
        teamId,
        userId: { in: [owner.id, manager.id] },
      },
      select: { userId: true, role: true },
    });
    const transferredRoles = new Map(
      transferredMemberships.map((membership) => [
        membership.userId,
        membership.role,
      ]),
    );
    assert.equal(transferredRoles.get(owner.id), TeamRole.MANAGER);
    assert.equal(transferredRoles.get(manager.id), TeamRole.OWNER);

    const newOwnerLeave = await request(
      "DELETE",
      `${membersPath}/me`,
      manager.id,
    );
    assert.equal(newOwnerLeave.status, 400);

    const memberLeave = await request(
      "DELETE",
      `${membersPath}/me`,
      member.id,
    );
    assert.equal(memberLeave.status, 204);

    const guestLeave = await request(
      "DELETE",
      `${membersPath}/me`,
      guest.id,
    );
    assert.equal(guestLeave.status, 204);

    const membership = await prisma.teamMember.findUnique({
      where: {
        teamId_userId: {
          teamId,
          userId: member.id,
        },
      },
    });
    assert.equal(membership, null);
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
