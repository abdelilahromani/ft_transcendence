import type {
  AdminUser,
  AdminUserId,
  AdminUserListFilters,
  AdminUserListResponse,
  UpdateAdminUserInput,
  UpdateAdminUserRoleInput,
} from "../types/adminUser";
import type { RegisterInput } from "./authApi";
import { apiRequest } from "./apiClient";

const adminUsersPath = "/admin/users";

export function createAdminUser(data: RegisterInput): Promise<AdminUser> {
  return apiRequest<AdminUser>(adminUsersPath, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function listAdminUsers(
  filters: AdminUserListFilters = {},
): Promise<AdminUserListResponse> {
  const params = new URLSearchParams();

  if (filters.search) {
    params.set("search", filters.search);
  }
  if (filters.globalRole) {
    params.set("globalRole", filters.globalRole);
  }
  if (filters.page !== undefined) {
    params.set("page", String(filters.page));
  }
  if (filters.limit !== undefined) {
    params.set("limit", String(filters.limit));
  }
  if (filters.sort) {
    params.set("sort", filters.sort);
  }
  if (filters.order) {
    params.set("order", filters.order);
  }

  const queryString = params.toString();
  return apiRequest<AdminUserListResponse>(
    `${adminUsersPath}${queryString ? `?${queryString}` : ""}`,
  );
}

export function getAdminUser(userId: AdminUserId): Promise<AdminUser> {
  return apiRequest<AdminUser>(`${adminUsersPath}/${userId}`);
}

export function updateAdminUser(
  userId: AdminUserId,
  data: UpdateAdminUserInput,
): Promise<AdminUser> {
  return apiRequest<AdminUser>(`${adminUsersPath}/${userId}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export function updateAdminUserRole(
  userId: AdminUserId,
  data: UpdateAdminUserRoleInput,
): Promise<AdminUser> {
  return apiRequest<AdminUser>(`${adminUsersPath}/${userId}/role`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export function deleteAdminUser(userId: AdminUserId): Promise<void> {
  return apiRequest<void>(`${adminUsersPath}/${userId}`, {
    method: "DELETE",
  });
}
