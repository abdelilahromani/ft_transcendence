import {
  TeamMembershipEndReason,
} from "../generated/prisma/enums";
import type {
  CreateTeamInput,
  UpdateTeamMemberRoleInput,
  UpdateTeamInput,
} from "../validators/team.validator";
import { prisma } from "../utils/prisma";
import {
  buildTeamAccessContext,
  canRemoveMember,
  getTeamAccessContext,
} from "./team-permission.service";
import {
  recordEndedMembership,
  type MembershipEndDetails,
} from "./team-membership-history.service";
import { canCreateTeams } from "./global-permission.service";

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

async function endTeamMembership(
  teamId: string,
  userId: string,
  endDetails: MembershipEndDetails,
) {
  await prisma.$transaction(async (transaction) => {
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
          },
        },
      },
    });

    if (!membership) {
      throw new TeamMemberNotFoundError();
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

  await endTeamMembership(teamId, userId, {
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
      members: {
        where: { userId: memberUserId },
        select: { role: true },
        take: 1,
      },
    },
  });

  if (!team) {
    throw new TeamNotFoundError();
  }

  if (memberUserId === currentUserId) {
    throw new TeamSelfRemovalError();
  }

  if (memberUserId === team.adminId) {
    throw new TeamAdminRemovalProtectedError();
  }

  const member = team.members[0];

  if (!member) {
    throw new TeamMemberNotFoundError();
  }

  if (!(await canRemoveMember(teamId, currentUserId, memberUserId))) {
    throw new TeamMemberRemovalDeniedError();
  }

  await endTeamMembership(teamId, memberUserId, {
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

  const member = await prisma.teamMember.findUnique({
    where: {
      teamId_userId: {
        teamId,
        userId: memberUserId,
      },
    },
    select: { role: true },
  });

  if (!member) {
    throw new TeamMemberNotFoundError();
  }

  const updatedMember = await prisma.teamMember.update({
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
          email: true,
          avatarUrl: true,
        },
      },
    },
  });

  const { user, ...membership } = updatedMember;

  return {
    ...membership,
    ...user,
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
          email: true,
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

  await prisma.team.delete({
    where: { id: teamId },
  });

  return {
    teamId: team.id,
    memberIds: [...new Set([
      team.adminId,
      ...team.members.map((member) => member.userId),
    ])],
    conversationId: team.conversation?.id ?? null,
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

  return prisma.team.update({
    where: { id: teamId },
    data,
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
      email: admin.email,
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
  return prisma.$transaction(async (tx) => {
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
}
