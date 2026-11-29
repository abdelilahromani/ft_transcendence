import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { GlobalRole, TeamRole } from "../src/generated/prisma/enums";
import {
  canAccessTeam,
  canAssignRoles,
  canManageInvitations,
  canRemoveMember,
  getTeamAccessContext,
  isTeamAdmin,
  isTeamManager,
} from "../src/services/team-permission.service";
import { prisma } from "../src/utils/prisma";

test("central team permissions follow the admin, manager, and member matrix", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const userIds: string[] = [];
  let teamId: string | undefined;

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

  try {
    const admin = await createUser("permission_admin", GlobalRole.ADMIN);
    const otherAdmin = await createUser(
      "permission_other_admin",
      GlobalRole.ADMIN,
    );
    const manager = await createUser("permission_manager");
    const otherManager = await createUser("permission_other_manager");
    const member = await createUser("permission_member");
    const outsider = await createUser("permission_outsider");

    const team = await prisma.team.create({
      data: {
        name: `Permission helpers ${suffix}`,
        createdById: admin.id,
        adminId: admin.id,
        members: {
          create: [
            { userId: manager.id, role: TeamRole.MANAGER },
            { userId: otherManager.id, role: TeamRole.MANAGER },
            { userId: member.id, role: TeamRole.MEMBER },
            { userId: otherAdmin.id, role: TeamRole.MEMBER },
          ],
        },
      },
      select: { id: true },
    });
    teamId = team.id;

    assert.equal(await isTeamAdmin(team.id, admin.id), true);
    assert.equal(await isTeamAdmin(team.id, otherAdmin.id), false);
    assert.equal(await isTeamAdmin(team.id, manager.id), false);

    assert.equal(await isTeamManager(team.id, manager.id), true);
    assert.equal(await isTeamManager(team.id, admin.id), false);
    assert.equal(await isTeamManager(team.id, member.id), false);

    for (const user of [admin, manager, member, otherAdmin]) {
      assert.equal(await canAccessTeam(team.id, user.id), true);
    }
    assert.equal(await canAccessTeam(team.id, outsider.id), false);

    assert.equal(await canManageInvitations(team.id, admin.id), true);
    assert.equal(await canManageInvitations(team.id, manager.id), true);
    assert.equal(await canManageInvitations(team.id, member.id), false);
    assert.equal(await canManageInvitations(team.id, otherAdmin.id), false);

    assert.equal(await canAssignRoles(team.id, admin.id), true);
    assert.equal(await canAssignRoles(team.id, manager.id), false);
    assert.equal(await canAssignRoles(team.id, member.id), false);
    assert.equal(await canAssignRoles(team.id, otherAdmin.id), false);

    const adminAccess = await getTeamAccessContext(team.id, admin.id);
    assert.deepEqual(adminAccess?.permissions, {
      canEditTeam: true,
      canDeleteTeam: true,
      canInvite: true,
      canManageInvitations: true,
      canAssignRoles: true,
      canRemoveMembers: true,
    });
    assert.equal(adminAccess?.role, null);
    assert.equal(adminAccess?.isTeamAdmin, true);

    const managerAccess = await getTeamAccessContext(team.id, manager.id);
    assert.deepEqual(managerAccess?.permissions, {
      canEditTeam: false,
      canDeleteTeam: false,
      canInvite: true,
      canManageInvitations: true,
      canAssignRoles: false,
      canRemoveMembers: true,
    });

    const memberAccess = await getTeamAccessContext(team.id, member.id);
    assert.equal(
      Object.values(memberAccess?.permissions ?? {}).some(Boolean),
      false,
    );

    const otherAdminMemberAccess = await getTeamAccessContext(
      team.id,
      otherAdmin.id,
    );
    assert.equal(otherAdminMemberAccess?.isTeamAdmin, false);
    assert.equal(otherAdminMemberAccess?.role, TeamRole.MEMBER);
    assert.equal(
      Object.values(otherAdminMemberAccess?.permissions ?? {}).some(Boolean),
      false,
    );

    assert.equal(await canRemoveMember(team.id, admin.id, manager.id), true);
    assert.equal(await canRemoveMember(team.id, admin.id, member.id), true);
    assert.equal(await canRemoveMember(team.id, manager.id, member.id), true);
    assert.equal(
      await canRemoveMember(team.id, manager.id, otherManager.id),
      false,
    );
    assert.equal(await canRemoveMember(team.id, manager.id, admin.id), false);
    assert.equal(await canRemoveMember(team.id, manager.id, manager.id), false);
    assert.equal(await canRemoveMember(team.id, member.id, manager.id), false);
    assert.equal(
      await canRemoveMember(team.id, otherAdmin.id, member.id),
      false,
    );
    assert.equal(await canRemoveMember(team.id, outsider.id, member.id), false);
    assert.equal(await canRemoveMember(team.id, admin.id, outsider.id), false);

    assert.equal(await canAccessTeam(randomUUID(), admin.id), false);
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
    }
  }
});
