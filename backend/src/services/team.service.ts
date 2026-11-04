import { GlobalRole, TeamRole } from "../generated/prisma/enums";
import type {
  AddTeamMemberInput,
  CreateTeamInput,
  TransferTeamOwnershipInput,
  UpdateTeamMemberRoleInput,
  UpdateTeamInput,
} from "../validators/team.validator";
import { prisma } from "../utils/prisma";

export class UserNotFoundError extends Error {
  constructor() {
    super("User not found");
    this.name = "UserNotFoundError";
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

export class TeamOwnerRequiredError extends Error {
  constructor() {
    super("Only the team owner can perform this action");
    this.name = "TeamOwnerRequiredError";
  }
}

export class TeamManagerRequiredError extends Error {
  constructor() {
    super("Only team owners and managers can add members");
    this.name = "TeamManagerRequiredError";
  }
}

export class TeamMemberAlreadyExistsError extends Error {
  constructor() {
    super("User is already a member of this team");
    this.name = "TeamMemberAlreadyExistsError";
  }
}

export class TeamMemberNotFoundError extends Error {
  constructor() {
    super("Team member not found");
    this.name = "TeamMemberNotFoundError";
  }
}

export class TeamOwnerRoleProtectedError extends Error {
  constructor() {
    super("The owner role cannot be changed from this endpoint");
    this.name = "TeamOwnerRoleProtectedError";
  }
}

export class TeamOwnerRemovalProtectedError extends Error {
  constructor() {
    super("The team owner cannot be removed");
    this.name = "TeamOwnerRemovalProtectedError";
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

export class TeamOwnerLeaveError extends Error {
  constructor() {
    super("Transfer ownership or delete the team before leaving");
    this.name = "TeamOwnerLeaveError";
  }
}

export class TeamOwnershipAlreadyAssignedError extends Error {
  constructor() {
    super("This user is already the team owner");
    this.name = "TeamOwnershipAlreadyAssignedError";
  }
}

export class TeamGuestOwnershipError extends Error {
  constructor() {
    super("A guest cannot become a team owner");
    this.name = "TeamGuestOwnershipError";
  }
}

export async function transferTeamOwnershipService(
  teamId: string,
  currentUserId: string,
  data: TransferTeamOwnershipInput,
) {
  return prisma.$transaction(async (tx) => {
    const team = await tx.team.findUnique({
      where: { id: teamId },
      select: {
        id: true,
        members: {
          where: {
            userId: { in: [currentUserId, data.userId] },
          },
          select: {
            userId: true,
            role: true,
            user: {
              select: { globalRole: true },
            },
          },
        },
      },
    });

    if (!team) {
      throw new TeamNotFoundError();
    }

    const currentMembership = team.members.find(
      (member) => member.userId === currentUserId,
    );

    if (!currentMembership) {
      throw new TeamAccessDeniedError();
    }

    if (currentMembership.role !== TeamRole.OWNER) {
      throw new TeamOwnerRequiredError();
    }

    if (data.userId === currentUserId) {
      throw new TeamOwnershipAlreadyAssignedError();
    }

    const newOwnerMembership = team.members.find(
      (member) => member.userId === data.userId,
    );

    if (!newOwnerMembership) {
      throw new TeamMemberNotFoundError();
    }

    if (newOwnerMembership.role === TeamRole.OWNER) {
      throw new TeamOwnershipAlreadyAssignedError();
    }

    if (newOwnerMembership.user.globalRole === GlobalRole.GUEST) {
      throw new TeamGuestOwnershipError();
    }

    const previousOwner = await tx.teamMember.updateMany({
      where: {
        teamId,
        userId: currentUserId,
        role: TeamRole.OWNER,
      },
      data: { role: TeamRole.MANAGER },
    });

    if (previousOwner.count !== 1) {
      throw new TeamOwnerRequiredError();
    }

    await tx.teamMember.update({
      where: {
        teamId_userId: {
          teamId,
          userId: data.userId,
        },
      },
      data: { role: TeamRole.OWNER },
    });

    return {
      previousOwner: {
        userId: currentUserId,
        role: TeamRole.MANAGER,
      },
      owner: {
        userId: data.userId,
        role: TeamRole.OWNER,
      },
    };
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

  if (membership.role === TeamRole.OWNER) {
    throw new TeamOwnerLeaveError();
  }

  await prisma.teamMember.delete({
    where: {
      teamId_userId: {
        teamId,
        userId,
      },
    },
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
      id: true,
      members: {
        where: { userId: currentUserId },
        select: { role: true },
        take: 1,
      },
    },
  });

  if (!team) {
    throw new TeamNotFoundError();
  }

  const currentMembership = team.members[0];

  if (!currentMembership) {
    throw new TeamAccessDeniedError();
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

  if (memberUserId === currentUserId) {
    throw new TeamSelfRemovalError();
  }

  if (member.role === TeamRole.OWNER) {
    throw new TeamOwnerRemovalProtectedError();
  }

  const ownerCanRemoveMember = currentMembership.role === TeamRole.OWNER;
  const managerCanRemoveMember =
    currentMembership.role === TeamRole.MANAGER &&
    member.role === TeamRole.MEMBER;

  if (!ownerCanRemoveMember && !managerCanRemoveMember) {
    throw new TeamMemberRemovalDeniedError();
  }

  await prisma.teamMember.delete({
    where: {
      teamId_userId: {
        teamId,
        userId: memberUserId,
      },
    },
  });
}

export async function updateTeamMemberRoleService(
  teamId: string,
  memberUserId: string,
  currentUserId: string,
  data: UpdateTeamMemberRoleInput,
) {
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    select: {
      id: true,
      members: {
        where: { userId: currentUserId },
        select: { role: true },
        take: 1,
      },
    },
  });

  if (!team) {
    throw new TeamNotFoundError();
  }

  const currentMembership = team.members[0];

  if (!currentMembership) {
    throw new TeamAccessDeniedError();
  }

  if (currentMembership.role !== TeamRole.OWNER) {
    throw new TeamOwnerRequiredError();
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

  if (member.role === TeamRole.OWNER) {
    throw new TeamOwnerRoleProtectedError();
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

export async function addTeamMemberService(
  teamId: string,
  currentUserId: string,
  data: AddTeamMemberInput,
) {
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    select: {
      id: true,
      members: {
        where: { userId: currentUserId },
        select: { role: true },
        take: 1,
      },
    },
  });

  if (!team) {
    throw new TeamNotFoundError();
  }

  const currentMembership = team.members[0];

  if (!currentMembership) {
    throw new TeamAccessDeniedError();
  }

  if (
    currentMembership.role !== TeamRole.OWNER &&
    currentMembership.role !== TeamRole.MANAGER
  ) {
    throw new TeamManagerRequiredError();
  }

  const user = await prisma.user.findUnique({
    where:
      "username" in data ? { username: data.username } : { email: data.email },
    select: {
      id: true,
      username: true,
      email: true,
      avatarUrl: true,
    },
  });

  if (!user) {
    throw new UserNotFoundError();
  }

  const existingMembership = await prisma.teamMember.findUnique({
    where: {
      teamId_userId: {
        teamId,
        userId: user.id,
      },
    },
    select: { userId: true },
  });

  if (existingMembership) {
    throw new TeamMemberAlreadyExistsError();
  }

  const membership = await prisma.teamMember.create({
    data: {
      teamId,
      userId: user.id,
      role: TeamRole.MEMBER,
    },
    select: {
      userId: true,
      role: true,
      joinedAt: true,
    },
  });

  return {
    ...membership,
    username: user.username,
    email: user.email,
    avatarUrl: user.avatarUrl,
  };
}

export async function getTeamMembersService(teamId: string, userId: string) {
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    select: {
      id: true,
      members: {
        where: { userId },
        select: { userId: true },
        take: 1,
      },
    },
  });

  if (!team) {
    throw new TeamNotFoundError();
  }

  if (team.members.length === 0) {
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

  const membership = team.members.find(
    (member) => member.userId === userId,
  );

  if (!membership) {
    throw new TeamAccessDeniedError();
  }

  if (membership.role !== TeamRole.OWNER) {
    throw new TeamOwnerRequiredError();
  }

  await prisma.team.delete({
    where: { id: teamId },
  });

  return {
    teamId: team.id,
    memberIds: team.members.map(
      (member) => member.userId,
    ),
    conversationId: team.conversation?.id ?? null,
  };
}

export async function updateTeamService(
  teamId: string,
  userId: string,
  data: UpdateTeamInput,
) {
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

  if (membership.role !== TeamRole.OWNER) {
    throw new TeamOwnerRequiredError();
  }

  return prisma.team.update({
    where: { id: teamId },
    data,
    select: {
      id: true,
      name: true,
      description: true,
      createdById: true,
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
      createdAt: true,
      updatedAt: true,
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

  if (!membership) {
    throw new TeamAccessDeniedError();
  }

  const { members, _count, ...teamDetails } = team;

  return {
    ...teamDetails,
    role: membership.role,
    joinedAt: membership.joinedAt,
    memberCount: _count.members,
  };
}

export async function getUserTeamsService(userId: string) {
  const memberships = await prisma.teamMember.findMany({
    where: { userId },
    orderBy: { joinedAt: "desc" },
    select: {
      role: true,
      joinedAt: true,
      team: {
        select: {
          id: true,
          name: true,
          description: true,
          createdById: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: { members: true },
          },
        },
      },
    },
  });

  return memberships.map(({ team, role, joinedAt }) => {
    const { _count, ...teamDetails } = team;

    return {
      ...teamDetails,
      role,
      joinedAt,
      memberCount: _count.members,
    };
  });
}

export async function createTeamService(
  userId: string,
  data: CreateTeamInput,
) {
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });

    if (!user) {
      throw new UserNotFoundError();
    }

    const team = await tx.team.create({
      data: {
        name: data.name,
        description: data.description,
        createdById: userId,
      },
      select: {
        id: true,
        name: true,
        description: true,
        createdById: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    await tx.teamMember.create({
      data: {
        teamId: team.id,
        userId,
        role: TeamRole.OWNER,
      },
    });

    return {
      ...team,
      role: TeamRole.OWNER,
    };
  });
}
