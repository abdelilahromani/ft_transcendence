import type {
  AdminAccessRequest,
  AdminAccessRequestId,
  AdminAccessRequestListFilters,
  AdminAccessRequestListResponse,
  AdminAccessRequestResponse,
  CreateAdminAccessRequestInput,
  CurrentAdminAccessRequestResponse,
  ReviewAdminAccessRequestInput,
} from "../types/adminAccessRequest";
import { apiRequest } from "./apiClient";

const adminAccessRequestPath = "/admin-access-requests";

export async function createAdminAccessRequest(
  data: CreateAdminAccessRequestInput,
): Promise<AdminAccessRequest> {
  const response = await apiRequest<AdminAccessRequestResponse>(
    adminAccessRequestPath,
    {
      method: "POST",
      body: JSON.stringify(data),
    },
  );

  return response.request;
}

export async function getMyAdminAccessRequest(): Promise<
  AdminAccessRequest | null
> {
  const response = await apiRequest<CurrentAdminAccessRequestResponse>(
    `${adminAccessRequestPath}/me`,
  );

  return response.request;
}

export async function cancelMyAdminAccessRequest(): Promise<
  AdminAccessRequest
> {
  const response = await apiRequest<AdminAccessRequestResponse>(
    `${adminAccessRequestPath}/me/cancel`,
    { method: "PATCH" },
  );

  return response.request;
}

export function listAdminAccessRequests(
  filters: AdminAccessRequestListFilters = {},
): Promise<AdminAccessRequestListResponse> {
  const params = new URLSearchParams();

  if (filters.status) {
    params.set("status", filters.status);
  }
  if (filters.search) {
    params.set("search", filters.search);
  }
  if (filters.page !== undefined) {
    params.set("page", String(filters.page));
  }
  if (filters.limit !== undefined) {
    params.set("limit", String(filters.limit));
  }

  const queryString = params.toString();
  const path = `${adminAccessRequestPath}${
    queryString ? `?${queryString}` : ""
  }`;

  return apiRequest<AdminAccessRequestListResponse>(path);
}

export async function approveAdminAccessRequest(
  requestId: AdminAccessRequestId,
  data: ReviewAdminAccessRequestInput = {},
): Promise<AdminAccessRequest> {
  const response = await apiRequest<AdminAccessRequestResponse>(
    `${adminAccessRequestPath}/${requestId}/approve`,
    {
      method: "PATCH",
      body: JSON.stringify(data),
    },
  );

  return response.request;
}

export async function rejectAdminAccessRequest(
  requestId: AdminAccessRequestId,
  data: ReviewAdminAccessRequestInput = {},
): Promise<AdminAccessRequest> {
  const response = await apiRequest<AdminAccessRequestResponse>(
    `${adminAccessRequestPath}/${requestId}/reject`,
    {
      method: "PATCH",
      body: JSON.stringify(data),
    },
  );

  return response.request;
}
