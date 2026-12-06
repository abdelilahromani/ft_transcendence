import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import jwt from "jsonwebtoken";
import app from "../src/app";
import {
  AdminAccessRequestStatus,
  ConversationType,
  GlobalRole,
  RequestStatus,
  TaskStatus,
  TeamInvitationStatus,
  TeamMembershipEndReason,
  TeamRole,
} from "../src/generated/prisma/enums";
import { prisma } from "../src/utils/prisma";

const jwtSecret = "admin-safe-user-deletion-test-secret";
process.env.JWT_SECRET = jwtSecret;

test("System Admin deletion safely removes or detaches all user data", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const userIds: string[] = [];
  const teamIds: string[] = [];
  const server = createServer(app);
  const previousIo = app.get("io");
  const previousRefreshPresenceSnapshots = app.get("refreshPresenceSnapshots");
  let disconnectedRoom: string | undefined;
  let refreshedUserIds: string[] = [];
  const notificationRooms: string[] = [];
  const accountDeletionEvents: Array<{ userId: string }> = [];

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
      select: { id: true },
    });
    userIds.push(user.id);
    return user;
  }

  try {
    const admin = await createUser("safe_delete_admin", GlobalRole.SUPER_ADMIN);
    const target = await createUser("safe_delete_target");
    const survivor = await createUser("safe_delete_survivor");

    const team = await prisma.team.create({
      data: {
        name: `Safe deletion team ${suffix}`,
        createdById: target.id,
        adminId: admin.id,
        members: {
          create: [
            { userId: target.id, role: TeamRole.MEMBER },
            { userId: survivor.id, role: TeamRole.MEMBER },
          ],
        },
      },
      select: { id: true },
    });
    teamIds.push(team.id);

    const task = await prisma.task.create({
      data: {
        title: `Safe deletion task ${suffix}`,
        status: TaskStatus.TODO,
        teamId: team.id,
        assigneeId: target.id,
        createdById: target.id,
      },
      select: { id: true },
    });

    const invitation = await prisma.teamInvitation.create({
      data: {
        teamId: team.id,
        inviterId: admin.id,
        inviteeId: target.id,
        status: TeamInvitationStatus.ACCEPTED,
        respondedAt: new Date(),
      },
      select: { id: true },
    });

    await prisma.friendship.create({
      data: {
        requestorId: target.id,
        receiverId: survivor.id,
        status: RequestStatus.ACCEPTED,
      },
    });

    await prisma.apiKey.create({
      data: {
        userId: target.id,
        keyHash: `safe-delete-key-${suffix}`,
      },
    });

    const targetRequest = await prisma.adminAccessRequest.create({
      data: {
        requesterId: target.id,
        reason: "Delete this request with its requester",
      },
      select: { id: true },
    });
    const reviewedRequest = await prisma.adminAccessRequest.create({
      data: {
        requesterId: survivor.id,
        reason: "Preserve this reviewed request",
        status: AdminAccessRequestStatus.REJECTED,
        reviewedById: target.id,
        reviewedAt: new Date(),
      },
      select: { id: true },
    });

    const targetHistory = await prisma.teamMembershipHistory.create({
      data: {
        teamId: randomUUID(),
        teamName: "Deleted user's history",
        userId: target.id,
        previousRole: TeamRole.MEMBER,
        joinedAt: new Date(),
        endedReason: TeamMembershipEndReason.LEFT,
      },
      select: { id: true },
    });
    const survivingHistory = await prisma.teamMembershipHistory.create({
      data: {
        teamId: randomUUID(),
        teamName: "Surviving history",
        userId: survivor.id,
        previousRole: TeamRole.MEMBER,
        joinedAt: new Date(),
        endedReason: TeamMembershipEndReason.REMOVED,
        endedById: target.id,
      },
      select: { id: true },
    });

    const directConversation = await prisma.conversation.create({
      data: {
        type: ConversationType.DIRECT,
        directKey: [target.id, survivor.id].sort().join(":"),
        members: {
          create: [{ userId: target.id }, { userId: survivor.id }],
        },
        messages: {
          create: [
            { content: "target direct message", senderId: target.id },
            { content: "survivor direct message", senderId: survivor.id },
          ],
        },
      },
      select: { id: true },
    });

    const teamConversation = await prisma.conversation.create({
      data: {
        type: ConversationType.TEAM,
        teamId: team.id,
        members: {
          create: [{ userId: target.id }, { userId: survivor.id }],
        },
        messages: {
          create: [
            { content: "target team message", senderId: target.id },
            { content: "survivor team message", senderId: survivor.id },
          ],
        },
      },
      select: { id: true },
    });

    app.set("io", {
      to(room: string | string[]) {
        return {
          emit(event: string, payload: { userId: string }) {
            if (event === "account:deleted") {
              assert.ok(Array.isArray(room));
              assert.ok(room.includes(`user:${survivor.id}`));
              assert.ok(room.includes(`user:${admin.id}`));
              accountDeletionEvents.push(payload);
            } else if (event === "notification:created") {
              assert.ok(typeof room === "string");
              notificationRooms.push(room);
            }
          },
        };
      },
      in(room: string) {
        disconnectedRoom = room;
        return {
          disconnectSockets(force: boolean) {
            assert.equal(force, true);
          },
        };
      },
    });
    app.set(
      "refreshPresenceSnapshots",
      async (affectedUserIds: string[]) => {
        refreshedUserIds = affectedUserIds;
      },
    );

    const adminToken = jwt.sign({ userId: admin.id }, jwtSecret);
    const response = await fetch(`${baseUrl}/api/admin/users/${target.id}`, {
      method: "DELETE",
      headers: { cookie: `token=${adminToken}` },
    });
    assert.equal(response.status, 204);

    assert.equal(disconnectedRoom, `user:${target.id}`);
    assert.deepEqual(accountDeletionEvents, [{ userId: target.id }]);
    assert.deepEqual(refreshedUserIds, [survivor.id]);
    assert.deepEqual(notificationRooms, [`user:${survivor.id}`]);
    assert.equal(
      await prisma.notification.count({
        where: {
          recipientId: survivor.id,
          eventType: "FRIEND_ACCOUNT_DELETED",
        },
      }),
      1,
    );
    assert.equal(await prisma.user.findUnique({ where: { id: target.id } }), null);
    assert.equal(
      await prisma.conversation.findUnique({
        where: { id: directConversation.id },
      }),
      null,
    );

    const remainingTeamConversation = await prisma.conversation.findUnique({
      where: { id: teamConversation.id },
      include: {
        members: true,
        messages: true,
      },
    });
    assert(remainingTeamConversation);
    assert.deepEqual(
      remainingTeamConversation.members.map((member) => member.userId),
      [survivor.id],
    );
    assert.deepEqual(
      remainingTeamConversation.messages.map((message) => message.senderId),
      [survivor.id],
    );

    const remainingTask = await prisma.task.findUniqueOrThrow({
      where: { id: task.id },
    });
    assert.equal(remainingTask.assigneeId, null);
    assert.equal(remainingTask.createdById, null);

    const remainingTeam = await prisma.team.findUniqueOrThrow({
      where: { id: team.id },
    });
    assert.equal(remainingTeam.createdById, null);
    assert.equal(remainingTeam.adminId, admin.id);
    assert.equal(
      await prisma.teamMember.findUnique({
        where: { teamId_userId: { teamId: team.id, userId: target.id } },
      }),
      null,
    );
    assert.equal(
      await prisma.teamInvitation.findUnique({
        where: { id: invitation.id },
      }),
      null,
    );
    assert.equal(
      await prisma.adminAccessRequest.findUnique({
        where: { id: targetRequest.id },
      }),
      null,
    );
    assert.equal(
      (
        await prisma.adminAccessRequest.findUniqueOrThrow({
          where: { id: reviewedRequest.id },
        })
      ).reviewedById,
      null,
    );
    assert.equal(
      await prisma.teamMembershipHistory.findUnique({
        where: { id: targetHistory.id },
      }),
      null,
    );
    assert.equal(
      (
        await prisma.teamMembershipHistory.findUniqueOrThrow({
          where: { id: survivingHistory.id },
        })
      ).endedById,
      null,
    );
    assert.equal(
      await prisma.apiKey.findUnique({ where: { userId: target.id } }),
      null,
    );
    assert.equal(
      await prisma.friendship.count({
        where: {
          OR: [{ requestorId: target.id }, { receiverId: target.id }],
        },
      }),
      0,
    );

    const deletedUserToken = jwt.sign({ userId: target.id }, jwtSecret);
    const oldSessionResponse = await fetch(`${baseUrl}/api/users`, {
      headers: { cookie: `token=${deletedUserToken}` },
    });
    assert.equal(oldSessionResponse.status, 401);
    assert.match(oldSessionResponse.headers.get("set-cookie") ?? "", /token=;/);
  } finally {
    app.set("io", previousIo);
    app.set("refreshPresenceSnapshots", previousRefreshPresenceSnapshots);
    await prisma.team.deleteMany({ where: { id: { in: teamIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
