export type TeamRole = "OWNER" | "MANAGER" | "MEMBER";

export const mockUser = {
  id: "ravi",
  name: "Ravi Menon",
};

export const mockMemberships: Record<string, TeamRole> = {
  "launch-crew": "MEMBER",
  "ops-desk": "MANAGER",
};
