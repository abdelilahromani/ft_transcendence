import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import jwt from "jsonwebtoken";
import app from "../src/app";
import {
  GlobalRole,
  TeamInvitationStatus,
  TeamRole,
} from "../src/generated/prisma/enums";
import { prisma } from "../src/utils/prisma";

const jwtSecret = "team-invitation-test-secret";
process.env.JWT_SECRET = jwtSecret;

type TestUser = {
  id: string;
  username: string;
  email: string;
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
    },
  });
}

test("team invitations require acceptance before membership", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const users: TestUser[] = [];
  let teamId: string | undefined;

  const server = createServer(app);
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", resolve),
  );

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
      ? jwt.sign({ userId }, jwtSecret, { expiresIn: "5m" })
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
    let responseBody: any;

    if (text) {
      try {
        responseBody = JSON.parse(text);
      } catch {
        responseBody = text;
      }
    }

    return {
      status: response.status,
      body: responseBody,
    };
  }

  try {
    const admin = await createUser(
      "invitation_admin",
      suffix,
      GlobalRole.ADMIN,
    );
    const manager = await createUser("invitation_manager", suffix);
    const member = await createUser("invitation_member", suffix);
    const outsider = await createUser("invitation_outsider", suffix);
    const acceptedInvitee = await createUser(
      "invitation_accepted",
      suffix,
    );
    const refusedInvitee = await createUser(
      "invitation_refused",
      suffix,
    );
    const cancelledInvitee = await createUser(
      "invitation_cancelled",
      suffix,
    );
    const formerMember = await createUser(
      "invitation_former_member",
      suffix,
    );
    users.push(
      admin,
      manager,
      member,
      outsider,
      acceptedInvitee,
      refusedInvitee,
      cancelledInvitee,
      formerMember,
    );

    const team = await prisma.team.create({
      data: {
        name: `Invitation test ${suffix}`,
        createdById: admin.id,
        adminId: admin.id,
        members: {
          create: [
            { userId: manager.id, role: TeamRole.MANAGER },
            { userId: member.id, role: TeamRole.MEMBER },
          ],
        },
      },
      select: { id: true },
    });
    teamId = team.id;
    const invitationsPath = `/api/teams/${teamId}/invitations`;

    const unauthenticatedUsers = await request("GET", "/api/users");
    assert.equal(unauthenticatedUsers.status, 401);

    const invalidUserLimit = await request(
      "GET",
      "/api/users?limit=51",
      admin.id,
    );
    assert.equal(invalidUserLimit.status, 400);

    const platformUserSearch = await request(
      "GET",
      "/api/users?search=INVITATION_ACCEPTED&limit=10",
      admin.id,
    );
    assert.equal(platformUserSearch.status, 200);
    assert.equal(platformUserSearch.body.users.length, 1);
    assert.equal(platformUserSearch.body.users[0].id, acceptedInvitee.id);
    assert.equal(
      Object.hasOwn(platformUserSearch.body.users[0], "email"),
      false,
    );

    const currentUserSearch = await request(
      "GET",
      "/api/users?search=invitation_admin&limit=10",
      admin.id,
    );
    assert.equal(currentUserSearch.status, 200);
    assert.equal(currentUserSearch.body.users.length, 0);

    const unauthenticated = await request(
      "POST",
      invitationsPath,
      undefined,
      { inviteeId: acceptedInvitee.id },
    );
    assert.equal(unauthenticated.status, 401);

    const emailPayload = await request(
      "POST",
      invitationsPath,
      admin.id,
      { email: acceptedInvitee.email },
    );
    assert.equal(emailPayload.status, 400);

    const usernamePayload = await request(
      "POST",
      invitationsPath,
      admin.id,
      { username: acceptedInvitee.username },
    );
    assert.equal(usernamePayload.status, 400);

    const memberInvite = await request(
      "POST",
      invitationsPath,
      member.id,
      { inviteeId: acceptedInvitee.id },
    );
    assert.equal(memberInvite.status, 403);

    const selfInvite = await request(
      "POST",
      invitationsPath,
      admin.id,
      { inviteeId: admin.id },
    );
    assert.equal(selfInvite.status, 400);

    const existingMemberInvite = await request(
      "POST",
      invitationsPath,
      admin.id,
      { inviteeId: member.id },
    );
    assert.equal(existingMemberInvite.status, 409);

    const staleAcceptedInvitation = await prisma.teamInvitation.create({
      data: {
        teamId,
        inviterId: admin.id,
        inviteeId: formerMember.id,
        status: TeamInvitationStatus.ACCEPTED,
        respondedAt: new Date(),
      },
    });
    const formerMemberReinvitation = await request(
      "POST",
      invitationsPath,
      admin.id,
      { inviteeId: formerMember.id },
    );
    assert.equal(formerMemberReinvitation.status, 201);
    assert.equal(
      formerMemberReinvitation.body.status,
      TeamInvitationStatus.PENDING,
    );
    assert.notEqual(
      formerMemberReinvitation.body.id,
      staleAcceptedInvitation.id,
    );
    assert.equal(
      await prisma.teamInvitation.findUnique({
        where: { id: staleAcceptedInvitation.id },
      }),
      null,
    );
    assert.equal(
      await prisma.teamInvitation.count({
        where: { teamId, inviteeId: formerMember.id },
      }),
      1,
    );

    const cancelFormerMemberReinvitation = await request(
      "DELETE",
      `/api/team-invitations/${formerMemberReinvitation.body.id}`,
      admin.id,
    );
    assert.equal(cancelFormerMemberReinvitation.status, 204);

    const adminInvitation = await request(
      "POST",
      invitationsPath,
      admin.id,
      { inviteeId: acceptedInvitee.id },
    );
    assert.equal(adminInvitation.status, 201);
    assert.equal(adminInvitation.body.status, TeamInvitationStatus.PENDING);
    assert.equal(adminInvitation.body.inviterId, admin.id);
    assert.equal(adminInvitation.body.inviteeId, acceptedInvitee.id);

    const membershipBeforeAcceptance = await prisma.teamMember.findUnique({
      where: {
        teamId_userId: {
          teamId,
          userId: acceptedInvitee.id,
        },
      },
    });
    assert.equal(membershipBeforeAcceptance, null);

    const accessBeforeAcceptance = await request(
      "GET",
      `/api/teams/${teamId}`,
      acceptedInvitee.id,
    );
    assert.equal(accessBeforeAcceptance.status, 403);

    const duplicatePending = await request(
      "POST",
      invitationsPath,
      manager.id,
      { inviteeId: acceptedInvitee.id },
    );
    assert.equal(duplicatePending.status, 409);

    const outsiderAccept = await request(
      "PATCH",
      `/api/team-invitations/${adminInvitation.body.id}/accept`,
      outsider.id,
    );
    assert.equal(outsiderAccept.status, 403);

    const accepted = await request(
      "PATCH",
      `/api/team-invitations/${adminInvitation.body.id}/accept`,
      acceptedInvitee.id,
    );
    assert.equal(accepted.status, 200);
    assert.equal(accepted.body.status, TeamInvitationStatus.ACCEPTED);
    assert.notEqual(accepted.body.respondedAt, null);

    const acceptedMemberships = await prisma.teamMember.findMany({
      where: {
        teamId,
        userId: acceptedInvitee.id,
      },
    });
    assert.equal(acceptedMemberships.length, 1);
    assert.equal(acceptedMemberships[0]?.role, TeamRole.MEMBER);

    const accessAfterAcceptance = await request(
      "GET",
      `/api/teams/${teamId}`,
      acceptedInvitee.id,
    );
    assert.equal(accessAfterAcceptance.status, 200);

    const acceptTwice = await request(
      "PATCH",
      `/api/team-invitations/${adminInvitation.body.id}/accept`,
      acceptedInvitee.id,
    );
    assert.equal(acceptTwice.status, 409);
    assert.equal(
      await prisma.teamMember.count({
        where: { teamId, userId: acceptedInvitee.id },
      }),
      1,
    );

    const deleteAccepted = await request(
      "DELETE",
      `/api/team-invitations/${adminInvitation.body.id}`,
      admin.id,
    );
    assert.equal(deleteAccepted.status, 409);

    const managerInvitation = await request(
      "POST",
      invitationsPath,
      manager.id,
      { inviteeId: refusedInvitee.id },
    );
    assert.equal(managerInvitation.status, 201);
    assert.equal(managerInvitation.body.inviterId, manager.id);

    const outsiderRefuse = await request(
      "PATCH",
      `/api/team-invitations/${managerInvitation.body.id}/refuse`,
      outsider.id,
    );
    assert.equal(outsiderRefuse.status, 403);

    const refused = await request(
      "PATCH",
      `/api/team-invitations/${managerInvitation.body.id}/refuse`,
      refusedInvitee.id,
    );
    assert.equal(refused.status, 200);
    assert.equal(refused.body.status, TeamInvitationStatus.REFUSED);
    assert.equal(
      await prisma.teamMember.count({
        where: { teamId, userId: refusedInvitee.id },
      }),
      0,
    );

    const resent = await request(
      "PATCH",
      `/api/team-invitations/${managerInvitation.body.id}/resend`,
      admin.id,
    );
    assert.equal(resent.status, 200);
    assert.equal(resent.body.status, TeamInvitationStatus.PENDING);
    assert.equal(resent.body.inviterId, admin.id);
    assert.equal(resent.body.respondedAt, null);
    assert.equal(
      await prisma.notification.count({
        where: { recipientId: refusedInvitee.id },
      }),
      0,
    );

    const refusedAgain = await request(
      "PATCH",
      `/api/team-invitations/${managerInvitation.body.id}/refuse`,
      refusedInvitee.id,
    );
    assert.equal(refusedAgain.status, 200);

    const deleteRefused = await request(
      "DELETE",
      `/api/team-invitations/${managerInvitation.body.id}`,
      manager.id,
    );
    assert.equal(deleteRefused.status, 204);
    assert.equal(
      await prisma.teamInvitation.findUnique({
        where: { id: managerInvitation.body.id },
      }),
      null,
    );

    const pendingInvitation = await request(
      "POST",
      invitationsPath,
      admin.id,
      { inviteeId: cancelledInvitee.id },
    );
    assert.equal(pendingInvitation.status, 201);

    const cancelPending = await request(
      "DELETE",
      `/api/team-invitations/${pendingInvitation.body.id}`,
      admin.id,
    );
    assert.equal(cancelPending.status, 204);
    assert.equal(
      await prisma.teamMember.count({
        where: { teamId, userId: cancelledInvitee.id },
      }),
      0,
    );

    const adminList = await request(
      "GET",
      invitationsPath,
      admin.id,
    );
    assert.equal(adminList.status, 200);
    assert.equal(adminList.body.length, 1);
    assert.equal(adminList.body[0].id, adminInvitation.body.id);

    const memberList = await request(
      "GET",
      invitationsPath,
      member.id,
    );
    assert.equal(memberList.status, 403);

    const receivedList = await request(
      "GET",
      "/api/team-invitations/me",
      acceptedInvitee.id,
    );
    assert.equal(receivedList.status, 200);
    assert.equal(receivedList.body.length, 1);
    assert.equal(receivedList.body[0].id, adminInvitation.body.id);
    assert.equal(
      receivedList.body[0].status,
      TeamInvitationStatus.ACCEPTED,
    );

    const acceptedInviteeAlerts = await prisma.notification.findMany({
      where: { recipientId: acceptedInvitee.id },
      select: { eventType: true },
    });
    assert.deepEqual(
      acceptedInviteeAlerts.map((alert) => alert.eventType),
      [],
    );

    const inviterAlerts = await prisma.notification.findMany({
      where: {
        recipientId: admin.id,
        eventType: "TEAM_INVITATION_ACCEPTED",
      },
    });
    assert.equal(inviterAlerts.length, 1);

    const canceledInviteeAlerts = await prisma.notification.findMany({
      where: { recipientId: cancelledInvitee.id },
      select: { eventType: true },
      orderBy: { createdAt: "asc" },
    });
    assert.deepEqual(
      canceledInviteeAlerts.map((alert) => alert.eventType).sort(),
      ["TEAM_INVITATION_CANCELED"],
    );
    const deleteTeam = await request(
      "DELETE",
      `/api/teams/${teamId}`,
      admin.id,
    );
    assert.equal(deleteTeam.status, 204);
    teamId = undefined;
    assert.equal(
      await prisma.teamInvitation.count({
        where: { id: adminInvitation.body.id },
      }),
      0,
    );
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
