import type { AuthUser } from "../utils/authApi";

export type AdminUserGlobalRole = AuthUser["globalRole"];

export type AdminUser = {
  id: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  globalRole: AdminUserGlobalRole;
  createdAt: string;
};

export type AdminUserId = AdminUser["id"];

export type AdminUserListFilters = {
  search?: string;
  globalRole?: AdminUserGlobalRole;
  page?: number;
  limit?: number;
  sort?: "createdAt" | "username" | "email" | "globalRole";
  order?: "asc" | "desc";
};

export type AdminUserPagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type AdminUserListResponse = {
  users: AdminUser[];
  pagination: AdminUserPagination;
};

export type UpdateAdminUserInput = {
  username?: string;
  email?: string;
};

export type UpdateAdminUserRoleInput = {
  globalRole: AdminUserGlobalRole;
};
