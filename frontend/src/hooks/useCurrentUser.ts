import { useQuery } from "@tanstack/react-query";
import {
  authKeys,
  getCurrentUser,
} from "../utils/authApi";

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
