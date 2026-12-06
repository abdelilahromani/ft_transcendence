import { useQuery } from "@tanstack/react-query";
import {
  authKeys,
  type AuthUser,
  getCurrentUser,
} from "../utils/authApi";

import { apiRequest } from "../utils/apiClient";

export function usePublicSession() {
  return useQuery({
    queryKey: ["auth", "publicSession"],
    queryFn: () => apiRequest<AuthUser | null>("/auth/session"),
    retry: false,
    gcTime: 0,
  });
}

export const currentUserQueryOptions = {
  queryKey: authKeys.currentUser,
  queryFn: getCurrentUser,
  retry: false,
  refetchInterval: 15_000,
  refetchIntervalInBackground: false,
  refetchOnWindowFocus: "always",
} as const;

export function useCurrentUser() {
  return useQuery(currentUserQueryOptions);
}
