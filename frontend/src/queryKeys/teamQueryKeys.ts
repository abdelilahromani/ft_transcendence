export const teamKeys = {
  all: ["teams"] as const,
  list: () => [...teamKeys.all, "list"] as const,
  history: () => [...teamKeys.all, "history"] as const,
  detail: (teamId: string) => [...teamKeys.all, "detail", teamId] as const,
  members: (teamId: string) =>
    [...teamKeys.detail(teamId), "members"] as const,
};

export const teamInvitationKeys = {
  all: ["team-invitations"] as const,
  teams: () => [...teamInvitationKeys.all, "team"] as const,
  team: (teamId: string) =>
    [...teamInvitationKeys.teams(), teamId] as const,
  received: () => [...teamInvitationKeys.all, "received"] as const,
};
