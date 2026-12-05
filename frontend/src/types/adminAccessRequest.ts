import type { AuthUser } from "../utils/authApi";

export type AdminAccessRequestStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED";

export type AdminAccessRequesterGlobalRole = AuthUser["globalRole"];

export type AdminAccessRequester = {
  id: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  globalRole: AdminAccessRequesterGlobalRole;
};

export type AdminAccessReviewer = {
  id: string;
  username: string;
  avatarUrl: string | null;
};

export type AdminAccessRequest = {
  id: string;
  requesterId: string;
  status: AdminAccessRequestStatus;
  reason: string;
  reviewedById: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  createdAt: string;
  updatedAt: string;
  requester: AdminAccessRequester;
  reviewedBy: AdminAccessReviewer | null;
};

export type AdminAccessRequestId = AdminAccessRequest["id"];

export type CreateAdminAccessRequestInput = {
  reason: string;
};

export type ReviewAdminAccessRequestInput = {
  reviewNote?: string;
};

export type AdminAccessRequestListFilters = {
  requestId?: AdminAccessRequestId;
  status?: AdminAccessRequestStatus;
  search?: string;
  page?: number;
  limit?: number;
};

export type AdminAccessReviewFilters = {
  requestId?: AdminAccessRequestId;
  status?: Extract<AdminAccessRequestStatus, "APPROVED" | "REJECTED">;
  page: number;
};

export type AdminAccessRequestPagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type AdminAccessRequestResponse = {
  request: AdminAccessRequest;
};

export type CurrentAdminAccessRequestResponse = {
  request: AdminAccessRequest | null;
};

export type AdminAccessRequestListResponse = {
  requests: AdminAccessRequest[];
  pagination: AdminAccessRequestPagination;
};
