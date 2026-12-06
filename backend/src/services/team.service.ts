import {
  TeamMembershipEndReason,
  type TeamRole,
} from "../generated/prisma/enums";
import type { Notification } from "../generated/prisma/client";
import { Prisma } from "../generated/prisma/client";
import type {
  CreateTeamInput,
  UpdateTeamMemberRoleInput,
  UpdateTeamInput,
} from "../validators/team.validator";
import { prisma } from "../utils/prisma";
import {
  buildTeamAccessContext,
  canRemoveMember,
  canViewMemberEmails,
  getTeamAccessContext,
} from "./team-permission.service";
import {
  recordEndedMembership,
  type MembershipEndDetails,
} from "./team-membership-history.service";
import { canCreateTeams } from "./global-permission.service";
import { createNotificationService } from "./notification.service";

export class UserNotFoundError extends Error {
  constructor() {
    super("User not found");
    this.name = "UserNotFoundError";
  }
}

export class TeamAdminRequiredError extends Error {
  constructor() {
    super("Only Admin accounts can create teams");
    this.name = "TeamAdminRequiredError";
  }
}

export class TeamNameAlreadyExistsError extends Error {
  constructor() {
    super("You already have a team with this name");
    this.name = "TeamNameAlreadyExistsError";
  }
}

async function assertTeamNameAvailable(
  transaction: Prisma.TransactionClient,
  adminId: string,
  name: string,
  excludeTeamId?: string,
) {
  const matches = await transaction.$queryRaw<{ id: string }[]>`
    SELECT id
    FROM teams
    WHERE admin_id = ${adminId}::uuid
      AND lower(btrim(name)) = lower(btrim(${name}))
      AND (${excludeTeamId ?? null}::uuid IS NULL OR id <> ${excludeTeamId ?? null}::uuid)
    LIMIT 1
  `;

  if (matches.length > 0) {
    throw new TeamNameAlreadyExistsError();
  }
}

function rethrowTeamNameConflict(error: unknown): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    throw new TeamNameAlreadyExistsError();
  }

  throw error;
}

export class TeamNotFoundError extends Error {
  constructor() {
    super("Team not found");
    this.name = "TeamNotFoundError";
  }
}

export class TeamAccessDeniedError extends Error {
  constructor() {
    super("You are not a member of this team");
    this.name = "TeamAccessDeniedError";
  }
}

export class TeamManagementDeniedError extends Error {
  constructor() {
    super("Only the controlling team Admin can manage this team");
    this.name = "TeamManagementDeniedError";
  }
}

export class TeamMemberNotFoundError extends Error {
  constructor() {
    super("Team member not found");
    this.name = "TeamMemberNotFoundError";
  }
}

export class TeamRoleAssignmentDeniedError extends Error {
  constructor() {
    super("Only the controlling team Admin can assign team roles");
    this.name = "TeamRoleAssignmentDeniedError";
  }
}

export class TeamAdminRemovalProtectedError extends Error {
  constructor() {
    super("The controlling team Admin cannot be removed from the team");
    this.name = "TeamAdminRemovalProtectedError";
  }
}

export class TeamSelfRemovalError extends Error {
  constructor() {
    super("Use the leave team endpoint to remove yourself");
    this.name = "TeamSelfRemovalError";
  }
}

export class TeamMemberRemovalDeniedError extends Error {
  constructor() {
    super("You do not have permission to remove this member");
    this.name = "TeamMemberRemovalDeniedError";
  }
}

function lockTeamMemberships(
  tx: Prisma.TransactionClient,
  teamId: string,
  userId: string,
  actorId = userId,
) {
  // A consistent lock order also covers two managers acting on one another.
  return tx.$queryRaw<{ role: TeamRole }[]>`
    SELECT role FROM team_members
    WHERE team_id = ${teamId}::uuid
      AND user_id IN (${userId}::uuid, ${actorId}::uuid)
    ORDER BY user_id FOR UPDATE
  `;
}

async function endTeamMembership(
  teamId: string,
  userId: string,
  endDetails: MembershipEndDetails,
) {
  return prisma.$transaction(async (transaction) => {
    await lockTeamMemberships(transaction, teamId, userId, endDetails.endedById);
    const membership = await transaction.teamMember.findUnique({
      where: {
        teamId_userId: {
          teamId,
          userId,
        },
      },
      select: {
        teamId: true,
        userId: true,
        role: true,
        joinedAt: true,
        team: {
          select: {
            name: true,
            description: true,
            adminId: true,
          },
        },
      },
    });

    if (!membership) {
      throw new TeamMemberNotFoundError();
    }

    if (endDetails.endedReason === TeamMembershipEndReason.REMOVED &&
        !(await canRemoveMember(teamId, endDetails.endedById, userId, transaction))) {
      throw new TeamMemberRemovalDeniedError();
    }

    await recordEndedMembership(
      transaction,
      {
        teamId: membership.teamId,
        teamName: membership.team.name,
        teamDescription: membership.team.description,
        userId: membership.userId,
        role: membership.role,
        joinedAt: membership.joinedAt,
      },
      endDetails,
    );

    await transaction.task.updateMany({
      where: { teamId, assigneeId: userId },
      data: { assigneeId: null },
    });

    await transaction.teamMember.delete({
      where: {
        teamId_userId: {
          teamId,
          userId,
        },
      },
    });

    await transaction.teamInvitation.deleteMany({
      where: {
        teamId,
        inviteeId: userId,
      },
    });

    if (endDetails.endedReason === TeamMembershipEndReason.REMOVED) {
      return createNotificationService(
        {
          recipientId: userId,
          actorId: endDetails.endedById,
          eventType: "TEAM_MEMBER_REMOVED",
          title: "Removed from team",
          body: `You were removed from ${membership.team.name}.`,
          targetPath: "/app/teams",
        },
        transaction,
      );
    }

    if (membership.team.adminId !== userId) {
      return createNotificationService(
        {
          recipientId: membership.team.adminId,
          actorId: userId,
          eventType: "TEAM_MEMBER_LEFT",
          title: "Member left team",
          body: `A member left ${membership.team.name}.`,
          targetPath: `/app/teams/${teamId}/members`,
        },
        transaction,
      );
    }

    return null;
  });
}

export async function leaveTeamService(teamId: string, userId: string) {
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    select: {
      id: true,
      members: {
        where: { userId },
        select: { role: true },
        take: 1,
      },
    },
  });

  if (!team) {
    throw new TeamNotFoundError();
  }

  const membership = team.members[0];

  if (!membership) {
    throw new TeamAccessDeniedError();
  }

  return endTeamMembership(teamId, userId, {
    endedReason: TeamMembershipEndReason.LEFT,
  });
}

export async function removeTeamMemberService(
  teamId: string,
  memberUserId: string,
  currentUserId: string,
) {
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    select: {
      adminId: true,
      admin: { select: { globalRole: true } },
      members: {
        where: { userId: { in: [currentUserId, memberUserId] } },
        select: { userId: true },
      },
    },
  });

  if (!team) {
    throw new TeamNotFoundError();
  }

  const actorIsAdmin = team.adminId === currentUserId && canCreateTeams(team.admin.globalRole);
  if (!actorIsAdmin && !team.members.some((member) => member.userId === currentUserId)) {
    throw new TeamNotFoundError();
  }

  if (memberUserId === currentUserId) {
    throw new TeamSelfRemovalError();
  }

  if (memberUserId === team.adminId) {
    throw new TeamAdminRemovalProtectedError();
  }

  if (!team.members.some((member) => member.userId === memberUserId)) {
    throw new TeamMemberNotFoundError();
  }

  return endTeamMembership(teamId, memberUserId, {
    endedReason: TeamMembershipEndReason.REMOVED,
    endedById: currentUserId,
  });
}

export async function updateTeamMemberRoleService(
  teamId: string,
  memberUserId: string,
  currentUserId: string,
  data: UpdateTeamMemberRoleInput,
) {
  const access = await getTeamAccessContext(teamId, currentUserId);

  if (!access) {
    throw new TeamNotFoundError();
  }

  if (!access.permissions.canAssignRoles) {
    throw new TeamRoleAssignmentDeniedError();
  }

  const { updatedMember, notification } = await prisma.$transaction(async (tx) => {
    const [member] = await lockTeamMemberships(tx, teamId, memberUserId);
    if (!member) {
      throw new TeamMemberNotFoundError();
    }
    const updatedMember = await tx.teamMember.update({
      where: {
        teamId_userId: {
          teamId,
          userId: memberUserId,
        },
      },
      data: { role: data.role },
      select: {
        userId: true,
        role: true,
        joinedAt: true,
        user: {
          select: {
            username: true,
            avatarUrl: true,
          },
        },
      },
    });
    const notification =
      member.role !== data.role && memberUserId !== currentUserId
        ? await createNotificationService(
            {
              recipientId: memberUserId,
              actorId: currentUserId,
              eventType: "TEAM_MEMBER_ROLE_UPDATED",
              title: "Team role changed",
              body: `Your team role is now ${data.role.toLowerCase()}.`,
              targetPath: `/app/teams/${teamId}/members`,
            },
            tx,
          )
        : null;
    return { updatedMember, notification };
  });

  const { user, ...membership } = updatedMember;

  return {
    ...membership,
    ...user,
    notification,
  };
}

export async function getTeamMembersService(teamId: string, userId: string) {
  const access = await getTeamAccessContext(teamId, userId);

  if (!access) {
    throw new TeamNotFoundError();
  }

  if (!access.canAccess) {
    throw new TeamAccessDeniedError();
  }

  const members = await prisma.teamMember.findMany({
    where: { teamId },
    orderBy: { joinedAt: "asc" },
    select: {
      userId: true,
      role: true,
      joinedAt: true,
      user: {
        select: {
          username: true,
          email: canViewMemberEmails(access),
          avatarUrl: true,
        },
      },
    },
  });

  return members.map(({ user, ...membership }) => ({
    ...membership,
    ...user,
  }));
}

export async function deleteTeamService(
  teamId: string,
  userId: string,
) {
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    select: {
      id: true,
      name: true,
      adminId: true,
      members: {
        select: {
          userId: true,
          role: true,
        },
      },
      conversation: {
        select: {
          id: true,
        },
      },
    },
  });

  if (!team) {
    throw new TeamNotFoundError();
  }

  const access = await getTeamAccessContext(teamId, userId);

  if (!access?.permissions.canDeleteTeam) {
    throw new TeamManagementDeniedError();
  }

  const memberIds = [...new Set([
    team.adminId,
    ...team.members.map((member) => member.userId),
  ])];
  const notifications = await prisma.$transaction(async (tx) => {
    await tx.team.delete({ where: { id: teamId } });
    const alerts = [];
    for (const memberId of memberIds) {
      if (memberId === userId) continue;
      alerts.push(
        await createNotificationService(
          {
            recipientId: memberId,
            actorId: userId,
            eventType: "TEAM_DELETED",
            title: "Team deleted",
            body: `${team.name} was deleted.`,
            targetPath: "/app/teams",
          },
          tx,
        ),
      );
    }
    return alerts;
  });

  return {
    teamId: team.id,
    memberIds,
    conversationId: team.conversation?.id ?? null,
    notifications,
  };
}

export async function updateTeamService(
  teamId: string,
  userId: string,
  data: UpdateTeamInput,
) {
  const access = await getTeamAccessContext(teamId, userId);

  if (!access) {
    throw new TeamNotFoundError();
  }

  if (!access.permissions.canEditTeam) {
    throw new TeamManagementDeniedError();
  }

  const teamSelect = {
    id: true,
    name: true,
    description: true,
    createdById: true,
    adminId: true,
    createdAt: true,
    updatedAt: true,
    members: { select: { userId: true } },
  } as const;

  try {
    return await prisma.$transaction(async (tx) => {
      const existingTeam = await tx.team.findUnique({
        where: { id: teamId },
        select: teamSelect,
      });
      if (!existingTeam) throw new TeamNotFoundError();

      if (data.name !== undefined && data.name !== existingTeam.name) {
        await assertTeamNameAvailable(tx, existingTeam.adminId, data.name, teamId);
      }

      const changed =
        (data.name !== undefined && data.name !== existingTeam.name) ||
        (data.description !== undefined &&
          data.description !== existingTeam.description);
      const team = changed
        ? await tx.team.update({
            where: { id: teamId },
            data,
            select: teamSelect,
          })
        : existingTeam;
      const notifications: Notification[] = [];
      if (!changed) {
        const { members, ...publicTeam } = team;
        return { team: publicTeam, notifications, changed };
      }
      const recipientIds = new Set([
        team.adminId,
        ...team.members.map((member) => member.userId),
      ]);
      for (const memberId of recipientIds) {
        if (memberId === userId) continue;
        notifications.push(
          await createNotificationService(
            {
              recipientId: memberId,
              actorId: userId,
              eventType: "TEAM_UPDATED",
              title: "Team updated",
              body: `${team.name} details were updated.`,
              targetPath: `/app/teams/${teamId}`,
            },
            tx,
          ),
        );
      }
      const { members, ...publicTeam } = team;
      return { team: publicTeam, notifications, changed };
    });
  } catch (error) {
    rethrowTeamNameConflict(error);
  }
}

export async function getTeamService(teamId: string, userId: string) {
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    select: {
      id: true,
      name: true,
      description: true,
      createdById: true,
      adminId: true,
      createdAt: true,
      updatedAt: true,
      admin: {
        select: {
          id: true,
          username: true,
          email: true,
          avatarUrl: true,
          globalRole: true,
        },
      },
      members: {
        where: { userId },
        select: {
          role: true,
          joinedAt: true,
        },
        take: 1,
      },
      _count: {
        select: { members: true },
      },
    },
  });

  if (!team) {
    throw new TeamNotFoundError();
  }

  const membership = team.members[0];
  const access = buildTeamAccessContext(
    team.adminId === userId && canCreateTeams(team.admin.globalRole),
    membership?.role ?? null,
    membership?.joinedAt ?? null,
  );

  if (!access.canAccess) {
    throw new TeamAccessDeniedError();
  }

  const { admin, members, _count, ...teamDetails } = team;

  return {
    ...teamDetails,
    admin: {
      userId: admin.id,
      username: admin.username,
      ...(canViewMemberEmails(access) && { email: admin.email }),
      avatarUrl: admin.avatarUrl,
    },
    isTeamAdmin: access.isTeamAdmin,
    role: access.role,
    joinedAt: access.joinedAt,
    permissions: access.permissions,
    memberCount: _count.members + 1,
  };
}

export async function getUserTeamsService(userId: string) {
  const teams = await prisma.team.findMany({
    where: {
      OR: [
        { adminId: userId },
        {
          members: {
            some: { userId },
          },
        },
      ],
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      description: true,
      createdById: true,
      adminId: true,
      createdAt: true,
      updatedAt: true,
      admin: {
        select: {
          id: true,
          username: true,
          avatarUrl: true,
          globalRole: true,
        },
      },
      members: {
        orderBy: { joinedAt: "asc" },
        select: {
          userId: true,
          role: true,
          joinedAt: true,
          user: {
            select: {
              username: true,
              avatarUrl: true,
            },
          },
        },
      },
      _count: {
        select: { members: true },
      },
    },
  });

  return teams.flatMap(({ admin, members, _count, ...teamDetails }) => {
    const membership = members.find((member) => member.userId === userId);
    const access = buildTeamAccessContext(
      teamDetails.adminId === userId && canCreateTeams(admin.globalRole),
      membership?.role ?? null,
      membership?.joinedAt ?? null,
    );

    if (!access.canAccess) {
      return [];
    }

    return [{
      ...teamDetails,
      isTeamAdmin: access.isTeamAdmin,
      role: access.role,
      joinedAt: access.joinedAt,
      permissions: access.permissions,
      memberCount: _count.members + 1,
      memberPreviews: [
        {
          userId: admin.id,
          username: admin.username,
          avatarUrl: admin.avatarUrl,
        },
        ...members.map((member) => ({
          userId: member.userId,
          username: member.user.username,
          avatarUrl: member.user.avatarUrl,
        })),
      ].slice(0, 4),
    }];
  });
}

export async function createTeamService(
  userId: string,
  data: CreateTeamInput,
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          globalRole: true,
        },
      });

      if (!user) {
        throw new UserNotFoundError();
      }

      if (!canCreateTeams(user.globalRole)) {
        throw new TeamAdminRequiredError();
      }

      await assertTeamNameAvailable(tx, userId, data.name);

      return tx.team.create({
        data: {
          name: data.name,
          description: data.description,
          createdById: userId,
          adminId: userId,
        },
        select: {
          id: true,
          name: true,
          description: true,
          createdById: true,
          adminId: true,
          createdAt: true,
          updatedAt: true,
        },
      });
    });
  } catch (error) {
    rethrowTeamNameConflict(error);
  }
}
