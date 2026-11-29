import type { AuthUser } from "./authApi";

export type GlobalPermissions = Readonly<{
  canRequestAdminAccess: boolean;
  canAccessAdminConsole: boolean;
  canReviewAdminAccessRequests: boolean;
  canManagePlatformUsers: boolean;
  canCreateTeams: boolean;
}>;

const NO_GLOBAL_PERMISSIONS: GlobalPermissions = Object.freeze({
  canRequestAdminAccess: false,
  canAccessAdminConsole: false,
  canReviewAdminAccessRequests: false,
  canManagePlatformUsers: false,
  canCreateTeams: false,
});

const GLOBAL_PERMISSION_MATRIX = {
  SUPER_ADMIN: Object.freeze({
    canRequestAdminAccess: false,
    canAccessAdminConsole: true,
    canReviewAdminAccessRequests: true,
    canManagePlatformUsers: true,
    canCreateTeams: true,
  }),
  ADMIN: Object.freeze({
    canRequestAdminAccess: false,
    canAccessAdminConsole: false,
    canReviewAdminAccessRequests: false,
    canManagePlatformUsers: false,
    canCreateTeams: true,
  }),
  USER: Object.freeze({
    canRequestAdminAccess: true,
    canAccessAdminConsole: false,
    canReviewAdminAccessRequests: false,
    canManagePlatformUsers: false,
    canCreateTeams: false,
  }),
  MODERATOR: NO_GLOBAL_PERMISSIONS,
  GUEST: NO_GLOBAL_PERMISSIONS,
} satisfies Record<AuthUser["globalRole"], GlobalPermissions>;

export function getGlobalPermissions(
  globalRole: AuthUser["globalRole"] | undefined,
): GlobalPermissions {
  return globalRole
    ? GLOBAL_PERMISSION_MATRIX[globalRole]
    : NO_GLOBAL_PERMISSIONS;
}
