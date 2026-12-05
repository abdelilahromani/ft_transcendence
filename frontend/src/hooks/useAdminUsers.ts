import {
  keepPreviousData,
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { adminAccessRequestKeys } from "../queryKeys/adminAccessRequestQueryKeys";
import { adminUserKeys } from "../queryKeys/adminUserQueryKeys";
import { teamInvitationKeys, teamKeys } from "../queryKeys/teamQueryKeys";
import type {
  AdminUser,
  AdminUserId,
  AdminUserListFilters,
  UpdateAdminUserInput,
  UpdateAdminUserRoleInput,
} from "../types/adminUser";
import {
  deleteAdminUser,
  getAdminUser,
  listAdminUsers,
  updateAdminUser,
  updateAdminUserRole,
} from "../utils/adminUserApi";
import { authKeys, type AuthUser } from "../utils/authApi";
import { ApiError } from "../utils/apiClient";
import { conversationKeys } from "./useConversations";
import { messageKeys } from "./useMessages";
import { platformUserKeys } from "./usePlatformUsers";

export { adminUserKeys } from "../queryKeys/adminUserQueryKeys";

export type UpdateAdminUserVariables = {
  userId: AdminUserId;
  data: UpdateAdminUserInput;
};

export type UpdateAdminUserRoleVariables = {
  userId: AdminUserId;
  data: UpdateAdminUserRoleInput;
};

export function useAdminUsers(
  filters: AdminUserListFilters = {},
  enabled = true,
) {
  return useQuery({
    queryKey: adminUserKeys.list(filters),
    queryFn: () => listAdminUsers(filters),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useAdminUser(userId: AdminUserId, enabled = true) {
  return useQuery<AdminUser | null>({
    queryKey: adminUserKeys.detail(userId),
    queryFn: () => getAdminUser(userId),
    enabled: Boolean(userId) && enabled,
    retry: (failureCount, error) =>
      failureCount < 1 && !(error instanceof ApiError && error.status === 404),
  });
}

export function useUpdateAdminUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ userId, data }: UpdateAdminUserVariables) =>
      updateAdminUser(userId, data),
    onSuccess: (user) => synchronizeAdminUserCaches(queryClient, user),
  });
}

export function useUpdateAdminUserRole() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ userId, data }: UpdateAdminUserRoleVariables) =>
      updateAdminUserRole(userId, data),
    onSuccess: (user) => synchronizeAdminUserCaches(queryClient, user),
  });
}

export function useVerifyAdminUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: getAdminUser,
    networkMode: "always",
    onSuccess: (user) => synchronizeAdminUserCaches(queryClient, user),
  });
}

export function useDeleteAdminUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (userId: AdminUserId) => deleteAdminUser(userId),
    onSuccess: (_data, userId) => {
      queryClient.removeQueries({
        queryKey: adminUserKeys.detail(userId),
        exact: true,
      });
      return invalidateAdminUserIdentityQueries(queryClient);
    },
  });
}

export function invalidateAdminUserLists(queryClient: QueryClient) {
  return queryClient.invalidateQueries({
    queryKey: adminUserKeys.lists(),
  });
}

function synchronizeAdminUserCaches(queryClient: QueryClient, user: AdminUser) {
  synchronizeCurrentUserCache(queryClient, user);
  queryClient.setQueryData(adminUserKeys.detail(user.id), user);
  return invalidateAdminUserIdentityQueries(queryClient);
}

export function invalidateAdminUserIdentityQueries(queryClient: QueryClient) {
  return Promise.all([
    invalidateAdminUserLists(queryClient),
    queryClient.invalidateQueries({
      queryKey: adminAccessRequestKeys.lists(),
    }),
    queryClient.invalidateQueries({ queryKey: authKeys.currentUser }),
    queryClient.invalidateQueries({ queryKey: platformUserKeys.all }),
    queryClient.invalidateQueries({ queryKey: teamKeys.all }),
    queryClient.invalidateQueries({ queryKey: teamInvitationKeys.all }),
    queryClient.invalidateQueries({ queryKey: ["tasks"] }),
    queryClient.invalidateQueries({ queryKey: conversationKeys.all }),
    queryClient.invalidateQueries({ queryKey: messageKeys.all }),
  ]);
}

function synchronizeCurrentUserCache(
  queryClient: QueryClient,
  user: AdminUser,
) {
  queryClient.setQueryData<AuthUser>(
    authKeys.currentUser,
    (currentUser) =>
      currentUser?.id === user.id
        ? {
            ...currentUser,
            username: user.username,
            email: user.email,
            avatarUrl: user.avatarUrl,
            globalRole: user.globalRole,
          }
        : currentUser,
  );
}
