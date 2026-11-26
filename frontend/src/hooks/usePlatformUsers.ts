import { useQuery } from "@tanstack/react-query";
import { getPlatformUsers } from "../utils/usersApi";

export const platformUserKeys = {
  all: ["platform-users"] as const,
  search: (search: string) =>
    [...platformUserKeys.all, "search", search] as const,
};

export function usePlatformUsers(
  search: string,
  enabled = true,
) {
  return useQuery({
    queryKey: platformUserKeys.search(search),
    queryFn: () => getPlatformUsers(search),
    enabled,
    retry: false,
  });
}
