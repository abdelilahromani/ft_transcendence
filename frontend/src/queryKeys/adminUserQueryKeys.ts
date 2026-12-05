import type { AdminUserId, AdminUserListFilters } from "../types/adminUser";

export const adminUserKeys = {
  all: ["admin-users"] as const,
  lists: () => [...adminUserKeys.all, "list"] as const,
  list: (filters: AdminUserListFilters = {}) =>
    [...adminUserKeys.lists(), filters] as const,
  details: () => [...adminUserKeys.all, "detail"] as const,
  detail: (userId: AdminUserId) =>
    [...adminUserKeys.details(), userId] as const,
  verification: (userId: AdminUserId) =>
    ["admin-user-verification", userId] as const,
};
