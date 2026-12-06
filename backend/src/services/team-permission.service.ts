import type { Prisma } from "../generated/prisma/client";
import { TeamRole } from "../generated/prisma/enums";
import { prisma } from "../utils/prisma";
import { canCreateTeams } from "./global-permission.service";

export type TeamPermissions = {
  canEditTeam: boolean;
  canDeleteTeam: boolean;
  canInvite: boolean;
  canManageInvitations: boolean;
  canAssignRoles: boolean;
  canRemoveMembers: boolean;
};

export type TeamAccessContext = {
  isTeamAdmin: boolean;
  role: TeamRole | null;
  joinedAt: Date | null;
  canAccess: boolean;
  permissions: TeamPermissions;
};

export function canViewMemberEmails(access: TeamAccessContext) {
  return access.isTeamAdmin || access.role === TeamRole.MANAGER;
}

export function buildTeamAccessContext(
  isTeamAdmin: boolean,
  role: TeamRole | null,
  joinedAt: Date | null = null,
): TeamAccessContext {
  const isManager = role === TeamRole.MANAGER;
  const canAccess = isTeamAdmin || isManager || role === TeamRole.MEMBER;

  return {
    isTeamAdmin,
    role,
    joinedAt,
    canAccess,
    permissions: {
      canEditTeam: isTeamAdmin,
      canDeleteTeam: isTeamAdmin,
      canInvite: isTeamAdmin || isManager,
      canManageInvitations: isTeamAdmin || isManager,
      canAssignRoles: isTeamAdmin,
      canRemoveMembers: isTeamAdmin || isManager,
    },
  };
}

export async function getTeamAccessContext(
  teamId: string,
  userId: string,
): Promise<TeamAccessContext | null> {
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    select: {
      adminId: true,
      admin: {
        select: { globalRole: true },
      },
      members: {
        where: { userId },
        select: {
          role: true,
          joinedAt: true,
        },
        take: 1,
      },
    },
  });

  if (!team) {
    return null;
  }

  const membership = team.members[0];

  return buildTeamAccessContext(
    team.adminId === userId && canCreateTeams(team.admin.globalRole),
    membership?.role ?? null,
    membership?.joinedAt ?? null,
  );
}

export async function isTeamAdmin(teamId: string, userId: string) {
  const context = await getTeamAccessContext(teamId, userId);
  return context?.isTeamAdmin ?? false;
}

export async function isTeamManager(teamId: string, userId: string) {
  const context = await getTeamAccessContext(teamId, userId);
  return context?.role === TeamRole.MANAGER;
}

export async function canAccessTeam(teamId: string, userId: string) {
  const context = await getTeamAccessContext(teamId, userId);
  return context?.canAccess ?? false;
}

export async function canManageInvitations(teamId: string, userId: string) {
  const context = await getTeamAccessContext(teamId, userId);
  return context?.permissions.canManageInvitations ?? false;
}

export async function canAssignRoles(teamId: string, userId: string) {
  const context = await getTeamAccessContext(teamId, userId);
  return context?.permissions.canAssignRoles ?? false;
}

export async function canRemoveMember(
  teamId: string,
  actorId: string,
  targetId: string,
  db: Prisma.TransactionClient = prisma,
) {
  if (actorId === targetId) {
    return false;
  }

  const team = await db.team.findUnique({
    where: { id: teamId },
    select: {
      adminId: true,
      admin: {
        select: { globalRole: true },
      },
      members: {
        where: {
          userId: { in: [actorId, targetId] },
        },
        select: {
          userId: true,
          role: true,
        },
      },
    },
  });

  if (!team || targetId === team.adminId) {
    return false;
  }

  const targetRole = team.members.find(
    (member) => member.userId === targetId,
  )?.role;

  if (!targetRole) {
    return false;
  }

  const actorIsAdmin =
    actorId === team.adminId && canCreateTeams(team.admin.globalRole);

  if (actorIsAdmin) {
    return true;
  }

  const actorRole = team.members.find(
    (member) => member.userId === actorId,
  )?.role;

  return actorRole === TeamRole.MANAGER && targetRole === TeamRole.MEMBER;
}
