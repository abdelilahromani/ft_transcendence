import type { AdminAccessRequestListFilters } from "../types/adminAccessRequest";

export const adminAccessRequestKeys = {
  all: ["admin-access-requests"] as const,
  mine: () => [...adminAccessRequestKeys.all, "me"] as const,
  lists: () => [...adminAccessRequestKeys.all, "list"] as const,
  list: (filters: AdminAccessRequestListFilters = {}) =>
    [...adminAccessRequestKeys.lists(), filters] as const,
};
