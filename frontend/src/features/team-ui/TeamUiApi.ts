import type {
  TeamUiAddMemberInput,
  TeamUiBaseTeam,
  TeamUiCreatedTeam,
  TeamUiCreateTeamInput,
  TeamUiCurrentUser,
  TeamUiMember,
  TeamUiMembersResponse,
  TeamUiOwnershipResult,
  TeamUiTeam,
  TeamUiTeamsResponse,
  TeamUiTransferOwnershipInput,
  TeamUiUpdateRoleInput,
  TeamUiUpdateTeamInput,
} from "./TeamUiTypes";

type TeamUiErrorBody = {
  message?: string;
  errors?: unknown;
};

export class TeamUiApiError extends Error {
  status: number;
  errors?: unknown;

  constructor(status: number, body: TeamUiErrorBody) {
    super(body.message ?? "Something went wrong");
    this.name = "TeamUiApiError";
    this.status = status;
    this.errors = body.errors;
  }
}

async function teamUiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...options,
    credentials: "include",
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });

  if (!response.ok) {
    let body: TeamUiErrorBody;

    try {
      body = (await response.json()) as TeamUiErrorBody;
    } catch {
      body = {};
    }

    throw new TeamUiApiError(response.status, body);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export const teamUiApi = {
  getCurrentUser() {
    return teamUiRequest<TeamUiCurrentUser>("/auth/me");
  },

  async getTeams() {
    const response = await teamUiRequest<TeamUiTeamsResponse>("/teams");
    return response.teams;
  },

  getTeam(teamId: string) {
    return teamUiRequest<TeamUiTeam>(`/teams/${teamId}`);
  },

  createTeam(data: TeamUiCreateTeamInput) {
    return teamUiRequest<TeamUiCreatedTeam>("/teams", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  updateTeam(teamId: string, data: TeamUiUpdateTeamInput) {
    return teamUiRequest<TeamUiBaseTeam>(`/teams/${teamId}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  },

  deleteTeam(teamId: string) {
    return teamUiRequest<void>(`/teams/${teamId}`, {
      method: "DELETE",
    });
  },

  async getMembers(teamId: string) {
    const response = await teamUiRequest<TeamUiMembersResponse>(
      `/teams/${teamId}/members`,
    );
    return response.members;
  },

  addMember(teamId: string, data: TeamUiAddMemberInput) {
    return teamUiRequest<TeamUiMember>(`/teams/${teamId}/members`, {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  updateMemberRole(
    teamId: string,
    userId: string,
    data: TeamUiUpdateRoleInput,
  ) {
    return teamUiRequest<TeamUiMember>(
      `/teams/${teamId}/members/${userId}`,
      {
        method: "PATCH",
        body: JSON.stringify(data),
      },
    );
  },

  removeMember(teamId: string, userId: string) {
    return teamUiRequest<void>(`/teams/${teamId}/members/${userId}`, {
      method: "DELETE",
    });
  },

  leaveTeam(teamId: string) {
    return teamUiRequest<void>(`/teams/${teamId}/members/me`, {
      method: "DELETE",
    });
  },

  transferOwnership(
    teamId: string,
    data: TeamUiTransferOwnershipInput,
  ) {
    return teamUiRequest<TeamUiOwnershipResult>(`/teams/${teamId}/owner`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  },
};
