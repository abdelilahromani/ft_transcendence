import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import jwt from "jsonwebtoken";
import app from "../src/app";
import { prisma } from "../src/utils/prisma";

test("concurrent team changes preserve membership, assignments and notifications", async (t) => {
  const secret = "team-membership-concurrency-test";
  process.env.JWT_SECRET = secret;
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api`;
  const owner = randomUUID(), member = randomUUID(), invitee = randomUUID();
  const teamId = randomUUID();
  const members = `/teams/${teamId}/members`;

  async function request(method: string, path: string, userId: string, data?: object) {
    const res = await fetch(base + path, {
      method,
      headers: {
        cookie: `token=${jwt.sign({ userId }, secret)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(data),
    });
    await res.arrayBuffer();
    return res.status;
  }

  try {
    for (const id of [owner, member, invitee]) {
      await prisma.user.create({ data: {
        id, email: `${id}@test.local`, username: id.slice(0, 12),
        globalRole: id === owner ? "ADMIN" : "USER",
      } });
    }
    await prisma.team.create({ data: {
      id: teamId, name: "Concurrency checks", adminId: owner,
      members: { create: { userId: member, role: "MEMBER" } },
    } });

    await t.test("removal clears assignments and records the final role once", async () => {
      const task = await prisma.task.create({ data: { teamId, title: "Existing task" } });
      const [assigned, created, promoted, ...removed] = await Promise.all([
        request("PUT", `/tasks/${task.id}`, owner, { assigneeId: member }),
        request("POST", "/tasks", owner, { teamId, title: "New task", assigneeId: member }),
        request("PATCH", `${members}/${member}`, owner, { role: "MANAGER" }),
        request("DELETE", `${members}/${member}`, owner),
        request("DELETE", `${members}/${member}`, owner),
      ]);
      assert.ok([200, 400].includes(assigned));
      assert.ok([201, 400].includes(created));
      assert.ok([200, 404].includes(promoted));
      assert.deepEqual(removed.sort(), [204, 404]);
      assert.equal(await prisma.task.count({ where: { teamId, assigneeId: member } }), 0);
      assert.equal(await prisma.teamMember.count({ where: { teamId, userId: member } }), 0);
      const history = await prisma.teamMembershipHistory.findMany({
        where: { teamId, userId: member }, select: { previousRole: true },
      });
      assert.deepEqual(history, [{ previousRole: promoted === 200 ? "MANAGER" : "MEMBER" }]);
      assert.equal(await prisma.notification.count({
        where: { recipientId: member, eventType: "TEAM_MEMBER_REMOVED" },
      }), 1);
    });

    await t.test("a member leaving during a role change has one accurate history entry", async () => {
      await prisma.teamMember.create({ data: { teamId, userId: member, role: "MEMBER" } });
      const [left, promoted] = await Promise.all([
        request("DELETE", members + "/me", member),
        request("PATCH", `${members}/${member}`, owner, { role: "MANAGER" }),
      ]);
      assert.equal(left, 204);
      assert.ok([200, 404].includes(promoted));
      const history = await prisma.teamMembershipHistory.findMany({
        where: { teamId, userId: member, endedReason: "LEFT" }, select: { previousRole: true },
      });
      assert.deepEqual(history, [{ previousRole: promoted === 200 ? "MANAGER" : "MEMBER" }]);
      assert.equal(await prisma.teamMember.count({ where: { teamId, userId: member } }), 0);
    });

    await t.test("accept and cancel record exactly one invitation outcome", async () => {
      const invitation = await prisma.teamInvitation.create({
        data: { teamId, inviteeId: invitee, inviterId: owner },
      });
      const path = `/team-invitations/${invitation.id}`;
      const [accept, ...cancels] = await Promise.all([
        request("PATCH", path + "/accept", invitee),
        request("DELETE", path, owner),
        request("DELETE", path, owner),
      ]);
      const accepted = accept === 200;
      if (accepted) assert.deepEqual(cancels, [409, 409]);
      else {
        assert.ok([404, 409].includes(accept));
        assert.deepEqual(cancels.sort(), [204, 404]);
      }
      const stored = await prisma.teamInvitation.findUnique({ where: { id: invitation.id } });
      assert.equal(stored?.status, accepted ? "ACCEPTED" : undefined);
      assert.equal(await prisma.teamMember.count({ where: { teamId, userId: invitee } }), accepted ? 1 : 0);
      const alerts = await prisma.notification.findMany({
        where: {
          recipientId: { in: [owner, invitee] },
          eventType: { in: ["TEAM_INVITATION_ACCEPTED", "TEAM_INVITATION_CANCELED"] },
        },
        select: { eventType: true, recipientId: true },
      });
      assert.deepEqual(alerts, [accepted
        ? { eventType: "TEAM_INVITATION_ACCEPTED", recipientId: owner }
        : { eventType: "TEAM_INVITATION_CANCELED", recipientId: invitee }]);
    });

    await t.test("deleting a team resolves pending role and task writes", async () => {
      await prisma.teamMember.create({ data: { teamId, userId: member, role: "MEMBER" } });
      const [deleted, created, promoted] = await Promise.all([
        request("DELETE", `/teams/${teamId}`, owner),
        request("POST", "/tasks", owner, { teamId, title: "Final task" }),
        request("PATCH", `${members}/${member}`, owner, { role: "MANAGER" }),
      ]);
      assert.equal(deleted, 204);
      assert.ok([201, 404].includes(created));
      assert.ok([200, 404].includes(promoted));
      assert.equal(await prisma.task.count({ where: { teamId } }), 0);
      assert.equal(await prisma.teamMember.count({ where: { teamId } }), 0);
    });
  } finally {
    try {
      await prisma.team.deleteMany({ where: { id: teamId } });
      await prisma.user.deleteMany({ where: { id: { in: [owner, member, invitee] } } });
    } finally {
      await prisma.$disconnect();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }
});
