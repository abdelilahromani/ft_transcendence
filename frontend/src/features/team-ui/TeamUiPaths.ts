export const teamUiPaths = {
  teams: "/teams",
  overview: (teamId: string) => `/teams/${teamId}`,
  members: (teamId: string) => `/teams/${teamId}/members`,
};
