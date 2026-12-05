import {
  keepPreviousData,
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect } from "react";
import type {
  AdminAccessRequestId,
  AdminAccessRequestListFilters,
  AdminAccessReviewFilters,
  CreateAdminAccessRequestInput,
  ReviewAdminAccessRequestInput,
} from "../types/adminAccessRequest";
import {
  approveAdminAccessRequest,
  cancelMyAdminAccessRequest,
  createAdminAccessRequest,
  getMyAdminAccessRequest,
  listAdminAccessRequests,
  listMyAdminAccessReviews,
  rejectAdminAccessRequest,
} from "../utils/adminAccessRequestApi";
import { adminAccessRequestKeys } from "../queryKeys/adminAccessRequestQueryKeys";
import { adminUserKeys } from "../queryKeys/adminUserQueryKeys";
import { teamKeys } from "../queryKeys/teamQueryKeys";
import type { AdminAccessRequest } from "../types/adminAccessRequest";
import type { AdminUser } from "../types/adminUser";
import { authKeys, type AuthUser } from "../utils/authApi";
import { getGlobalPermissions } from "../utils/globalPermissions";

export { adminAccessRequestKeys } from "../queryKeys/adminAccessRequestQueryKeys";

export type ReviewAdminAccessRequestVariables = {
  requestId: AdminAccessRequestId;
  data?: ReviewAdminAccessRequestInput;
};

export function useMyAdminAccessRequest(enabled = true) {
  return useQuery({
    queryKey: adminAccessRequestKeys.mine(),
    queryFn: getMyAdminAccessRequest,
    enabled,
  });
}

export function useMyAdminAccessReviews(filters: AdminAccessReviewFilters) {
  return useQuery({
    queryKey: adminAccessRequestKeys.reviews(filters),
    queryFn: () => listMyAdminAccessReviews(filters),
  });
}

export function useSynchronizeAdminAccessPermissions(
  currentUser: AuthUser | undefined,
) {
  const queryClient = useQueryClient();
  const canRequestAdminAccess = getGlobalPermissions(
    currentUser?.globalRole,
  ).canRequestAdminAccess;
  const { data: request } = useMyAdminAccessRequest(
    Boolean(currentUser) && canRequestAdminAccess,
  );

  useEffect(() => {
    if (
      !currentUser ||
      !request ||
      request.requesterId !== currentUser.id ||
      request.requester.globalRole === currentUser.globalRole
    ) {
      return;
    }

    // The session may be newer than the cached request.
    void queryClient.invalidateQueries({ queryKey: authKeys.currentUser });
    void queryClient.invalidateQueries({ queryKey: teamKeys.all });
  }, [currentUser, queryClient, request]);
}

export function useAdminAccessRequests(
  filters: AdminAccessRequestListFilters = {},
  enabled = true,
) {
  return useQuery({
    queryKey: adminAccessRequestKeys.list(filters),
    queryFn: () => listAdminAccessRequests(filters),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useCreateAdminAccessRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateAdminAccessRequestInput) =>
      createAdminAccessRequest(data),
    onSuccess: (request) =>
      synchronizeAdminAccessRequestCaches(queryClient, request),
  });
}

export function useCancelMyAdminAccessRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: cancelMyAdminAccessRequest,
    onSuccess: (request) =>
      synchronizeAdminAccessRequestCaches(queryClient, request),
  });
}

export function useApproveAdminAccessRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      requestId,
      data,
    }: ReviewAdminAccessRequestVariables) =>
      approveAdminAccessRequest(requestId, data),
    onSuccess: (request) =>
      synchronizeAdminAccessRequestCaches(queryClient, request),
  });
}

export function useRejectAdminAccessRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      requestId,
      data,
    }: ReviewAdminAccessRequestVariables) =>
      rejectAdminAccessRequest(requestId, data),
    onSuccess: (request) =>
      synchronizeAdminAccessRequestCaches(queryClient, request),
  });
}

export function invalidateAdminAccessRequestLists(queryClient: QueryClient) {
  return queryClient.invalidateQueries({
    queryKey: adminAccessRequestKeys.lists(),
  });
}

export async function synchronizeAdminAccessRequestCaches(
  queryClient: QueryClient,
  request: AdminAccessRequest,
) {
  const currentUser = queryClient.getQueryData<AuthUser>(
    authKeys.currentUser,
  );
  const requesterIsCurrentUser = currentUser?.id === request.requesterId;
  const globalRoleChanged =
    requesterIsCurrentUser &&
    currentUser.globalRole !== request.requester.globalRole;

  if (requesterIsCurrentUser) {
    queryClient.setQueryData(
      adminAccessRequestKeys.mine(),
      request,
    );
  }

  queryClient.setQueryData<AdminUser>(
    adminUserKeys.detail(request.requesterId),
    (user) =>
      user
        ? {
            ...user,
            username: request.requester.username,
            email: request.requester.email,
            avatarUrl: request.requester.avatarUrl,
            globalRole: request.requester.globalRole,
          }
        : user,
  );

  await Promise.all([
    invalidateAdminAccessRequestLists(queryClient),
    queryClient.invalidateQueries({ queryKey: adminUserKeys.lists() }),
    ...(globalRoleChanged
      ? [
          queryClient.invalidateQueries({ queryKey: authKeys.currentUser }),
          queryClient.invalidateQueries({ queryKey: teamKeys.all }),
        ]
      : []),
  ]);
}
