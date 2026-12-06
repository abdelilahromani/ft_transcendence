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

const jwtSecret = "team-invitation-permissions-test-secret";
process.env.JWT_SECRET = jwtSecret;

test("team admins and managers manage invitations without granting early access", async () => {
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

  async function request(
    method: string,
    path: string,
    userId: string,
    body?: object,
  ) {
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

  try {
    const admin = await createUser("invitation_admin", GlobalRole.ADMIN);
    const otherAdmin = await createUser(
      "invitation_other_admin",
      GlobalRole.ADMIN,
    );
    const manager = await createUser("invitation_manager");
    const member = await createUser("invitation_member");
    const acceptedInvitee = await createUser("invitation_accepted");
    const refusedInvitee = await createUser("invitation_refused");
    const cancelledInvitee = await createUser("invitation_cancelled");

    const team = await prisma.team.create({
      data: {
        name: `Invitation permissions ${suffix}`,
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
    const teamPath = `/api/teams/${team.id}`;
    const invitationsPath = `${teamPath}/invitations`;

    for (const deniedUser of [member, otherAdmin]) {
      const send = await request("POST", invitationsPath, deniedUser.id, {
        inviteeId: acceptedInvitee.id,
      });
      assert.equal(send.status, 403);

      const list = await request("GET", invitationsPath, deniedUser.id);
      assert.equal(list.status, 403);
    }

    const adminInvitation = await request(
      "POST",
      invitationsPath,
      admin.id,
      { inviteeId: acceptedInvitee.id },
    );
    assert.equal(adminInvitation.status, 201);
    assert.equal(adminInvitation.body.status, TeamInvitationStatus.PENDING);
    assert.equal(adminInvitation.body.inviterId, admin.id);

    const inbox = await request("GET", "/api/team-invitations/me", acceptedInvitee.id);
    assert.equal(inbox.status, 200);
    assert.equal(inbox.body[0].inviter.id, admin.id);
    assert.ok(!Object.hasOwn(inbox.body[0].inviter, "email"));

    assert.equal(
      await prisma.teamMember.count({
        where: { teamId: team.id, userId: acceptedInvitee.id },
      }),
      0,
    );
    assert.equal(
      (await request("GET", teamPath, acceptedInvitee.id)).status,
      403,
    );

    for (const managerUser of [admin, manager]) {
      const list = await request("GET", invitationsPath, managerUser.id);
      assert.equal(list.status, 200);
      assert.equal(list.body.length, 1);
      assert.ok(!Object.hasOwn(list.body[0].invitee, "email"));
      assert.ok(!Object.hasOwn(list.body[0].inviter, "email"));
    }

    const accepted = await request(
      "PATCH",
      `/api/team-invitations/${adminInvitation.body.id}/accept`,
      acceptedInvitee.id,
    );
    assert.equal(accepted.status, 200);
    assert.equal(accepted.body.status, TeamInvitationStatus.ACCEPTED);

    const acceptedMembership = await prisma.teamMember.findUnique({
      where: {
        teamId_userId: {
          teamId: team.id,
          userId: acceptedInvitee.id,
        },
      },
      select: { role: true },
    });
    assert.equal(acceptedMembership?.role, TeamRole.MEMBER);
    assert.equal(
      (await request("GET", teamPath, acceptedInvitee.id)).status,
      200,
    );

    const deleteAccepted = await request(
      "DELETE",
      `/api/team-invitations/${adminInvitation.body.id}`,
      manager.id,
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

    const refused = await request(
      "PATCH",
      `/api/team-invitations/${managerInvitation.body.id}/refuse`,
      refusedInvitee.id,
    );
    assert.equal(refused.status, 200);
    assert.equal(refused.body.status, TeamInvitationStatus.REFUSED);
    assert.equal(
      await prisma.teamMember.count({
        where: { teamId: team.id, userId: refusedInvitee.id },
      }),
      0,
    );

    const memberResend = await request(
      "PATCH",
      `/api/team-invitations/${managerInvitation.body.id}/resend`,
      member.id,
    );
    assert.equal(memberResend.status, 403);

    const resent = await request(
      "PATCH",
      `/api/team-invitations/${managerInvitation.body.id}/resend`,
      admin.id,
    );
    assert.equal(resent.status, 200);
    assert.equal(resent.body.status, TeamInvitationStatus.PENDING);
    assert.equal(resent.body.inviterId, admin.id);

    const refusedAgain = await request(
      "PATCH",
      `/api/team-invitations/${managerInvitation.body.id}/refuse`,
      refusedInvitee.id,
    );
    assert.equal(refusedAgain.status, 200);

    const managerDelete = await request(
      "DELETE",
      `/api/team-invitations/${managerInvitation.body.id}`,
      manager.id,
    );
    assert.equal(managerDelete.status, 204);

    const pendingToCancel = await request(
      "POST",
      invitationsPath,
      admin.id,
      { inviteeId: cancelledInvitee.id },
    );
    assert.equal(pendingToCancel.status, 201);

    const memberCancel = await request(
      "DELETE",
      `/api/team-invitations/${pendingToCancel.body.id}`,
      member.id,
    );
    assert.equal(memberCancel.status, 403);

    const unrelatedAdminCancel = await request(
      "DELETE",
      `/api/team-invitations/${pendingToCancel.body.id}`,
      otherAdmin.id,
    );
    assert.equal(unrelatedAdminCancel.status, 403);

    const cancelPath = `/api/team-invitations/${pendingToCancel.body.id}`;
    const cancellations = await Promise.all([
      request("DELETE", cancelPath, manager.id),
      request("DELETE", cancelPath, admin.id),
    ]);
    assert.deepEqual(cancellations.map(response => response.status).sort(), [204, 404]);
    assert.equal(await prisma.notification.count({
      where: { recipientId: cancelledInvitee.id, eventType: "TEAM_INVITATION_CANCELED" },
    }), 1);
    assert.equal(
      await prisma.teamInvitation.findUnique({
        where: { id: pendingToCancel.body.id },
      }),
      null,
    );

    const invitee = await createUser("invitation_concurrent");
    const invitation = await request("POST", invitationsPath, admin.id, { inviteeId: invitee.id });
    assert.equal(invitation.status, 201);
    const path = `/api/team-invitations/${invitation.body.id}`;
    const [accept, cancel] = await Promise.all([
      request("PATCH", `${path}/accept`, invitee.id),
      request("DELETE", path, manager.id),
    ]);
    const stored = await prisma.teamInvitation.findUnique({ where: { id: invitation.body.id } });
    const membershipCount = await prisma.teamMember.count({ where: { teamId: team.id, userId: invitee.id } });
    const alerts = await prisma.notification.findMany({
      where: { OR: [
        { actorId: invitee.id, recipientId: admin.id, eventType: "TEAM_INVITATION_ACCEPTED" },
        { recipientId: invitee.id, eventType: "TEAM_INVITATION_CANCELED" },
      ] },
      select: { eventType: true },
    });
    if (accept.status === 200) {
      assert.equal(cancel.status, 409);
      assert.equal(stored?.status, TeamInvitationStatus.ACCEPTED);
      assert.equal(membershipCount, 1);
      assert.deepEqual(alerts, [{ eventType: "TEAM_INVITATION_ACCEPTED" }]);
    } else {
      assert.ok([404, 409].includes(accept.status));
      assert.equal(cancel.status, 204);
      assert.equal(stored, null);
      assert.equal(membershipCount, 0);
      assert.deepEqual(alerts, [{ eventType: "TEAM_INVITATION_CANCELED" }]);
    }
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
