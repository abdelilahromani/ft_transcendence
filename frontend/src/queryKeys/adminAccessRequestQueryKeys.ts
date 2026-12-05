import type {
  AdminAccessRequestListFilters,
  AdminAccessReviewFilters,
} from "../types/adminAccessRequest";

export const adminAccessRequestKeys = {
  all: ["admin-access-requests"] as const,
  mine: () => [...adminAccessRequestKeys.all, "me"] as const,
  reviews: (filters: AdminAccessReviewFilters) =>
    [...adminAccessRequestKeys.all, "reviews", filters] as const,
  lists: () => [...adminAccessRequestKeys.all, "list"] as const,
  list: (filters: AdminAccessRequestListFilters = {}) =>
    [...adminAccessRequestKeys.lists(), filters] as const,
  reviewTargets: () => [...adminAccessRequestKeys.all, "review-target"] as const,
  reviewTarget: (requestId?: string) =>
    [...adminAccessRequestKeys.reviewTargets(), requestId] as const,
};

export const adminAccessVerificationKeys = {
  mine: (userId: string) => ["admin-access-verification", "mine", userId] as const,
  review: (requestId?: string) =>
    ["admin-access-verification", "review", requestId] as const,
};
