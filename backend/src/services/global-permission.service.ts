import { GlobalRole } from "../generated/prisma/enums";

export type GlobalPermissions = Readonly<{
  canRequestAdminAccess: boolean;
  canAccessAdminConsole: boolean;
  canReviewAdminAccessRequests: boolean;
  canManagePlatformUsers: boolean;
  canCreateTeams: boolean;
}>;

const GLOBAL_PERMISSION_MATRIX = {
  [GlobalRole.SUPER_ADMIN]: Object.freeze({
    canRequestAdminAccess: false,
    canAccessAdminConsole: true,
    canReviewAdminAccessRequests: true,
    canManagePlatformUsers: true,
    canCreateTeams: true,
  }),
  [GlobalRole.ADMIN]: Object.freeze({
    canRequestAdminAccess: false,
    canAccessAdminConsole: false,
    canReviewAdminAccessRequests: false,
    canManagePlatformUsers: false,
    canCreateTeams: true,
  }),
  [GlobalRole.USER]: Object.freeze({
    canRequestAdminAccess: true,
    canAccessAdminConsole: false,
    canReviewAdminAccessRequests: false,
    canManagePlatformUsers: false,
    canCreateTeams: false,
  }),
  // MODERATOR and GUEST are legacy roles. They do not participate in the
  // ADMIN-request workflow and receive no new global permissions here.
  [GlobalRole.MODERATOR]: Object.freeze({
    canRequestAdminAccess: false,
    canAccessAdminConsole: false,
    canReviewAdminAccessRequests: false,
    canManagePlatformUsers: false,
    canCreateTeams: false,
  }),
  [GlobalRole.GUEST]: Object.freeze({
    canRequestAdminAccess: false,
    canAccessAdminConsole: false,
    canReviewAdminAccessRequests: false,
    canManagePlatformUsers: false,
    canCreateTeams: false,
  }),
} satisfies Record<GlobalRole, GlobalPermissions>;

export function getGlobalPermissions(
  globalRole: GlobalRole,
): GlobalPermissions {
  return GLOBAL_PERMISSION_MATRIX[globalRole];
}

export function isSystemAdmin(globalRole: GlobalRole): boolean {
  return globalRole === GlobalRole.SUPER_ADMIN;
}

export function canRequestAdminAccess(globalRole: GlobalRole): boolean {
  return getGlobalPermissions(globalRole).canRequestAdminAccess;
}

export function canAccessAdminConsole(globalRole: GlobalRole): boolean {
  return getGlobalPermissions(globalRole).canAccessAdminConsole;
}

export function canReviewAdminAccessRequests(
  globalRole: GlobalRole,
): boolean {
  return getGlobalPermissions(globalRole).canReviewAdminAccessRequests;
}

export function canManagePlatformUsers(globalRole: GlobalRole): boolean {
  return getGlobalPermissions(globalRole).canManagePlatformUsers;
}

export function canCreateTeams(globalRole: GlobalRole): boolean {
  return getGlobalPermissions(globalRole).canCreateTeams;
}
