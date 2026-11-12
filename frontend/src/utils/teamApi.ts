import type {
  AddTeamMemberInput,
  CreatedTeam,
  CreateTeamInput,
  Team,
  TeamMember,
  TeamRecord,
  TransferTeamOwnershipInput,
  TransferTeamOwnershipResult,
  UpdateTeamInput,
  UpdateTeamMemberRoleInput,
} from "../types/team";

const API_URL = import.meta.env.VITE_API_URL ?? "/api";

type ApiErrorBody = {
  message?: string;
  errors?: unknown;
};

export class ApiError extends Error {
  status: number;
  errors?: unknown;

  constructor(status: number, body: ApiErrorBody) {
    super(body.message ?? "Something went wrong");
    this.name = "ApiError";
    this.status = status;
    this.errors = body.errors;
  }
}

async function apiRequest<T>(path: string, options: RequestInit = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as ApiErrorBody;
    throw new ApiError(response.status, body);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export async function getTeams() {
  const result = await apiRequest<{ teams: Team[] }>("/teams");
  return result.teams;
}

export function getTeam(teamId: string) {
  return apiRequest<Team>(`/teams/${teamId}`);
}

export async function getTeamMembers(teamId: string) {
  const result = await apiRequest<{ members: TeamMember[] }>(
    `/teams/${teamId}/members`,
  );
  return result.members;
}

export function createTeam(data: CreateTeamInput) {
  return apiRequest<CreatedTeam>("/teams", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function updateTeam(teamId: string, data: UpdateTeamInput) {
  return apiRequest<TeamRecord>(`/teams/${teamId}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export function deleteTeam(teamId: string) {
  return apiRequest<void>(`/teams/${teamId}`, {
    method: "DELETE",
  });
}

export function addTeamMember(teamId: string, data: AddTeamMemberInput) {
  return apiRequest<TeamMember>(`/teams/${teamId}/members`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function updateTeamMemberRole(
  teamId: string,
  userId: string,
  data: UpdateTeamMemberRoleInput,
) {
  return apiRequest<TeamMember>(`/teams/${teamId}/members/${userId}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export function removeTeamMember(teamId: string, userId: string) {
  return apiRequest<void>(`/teams/${teamId}/members/${userId}`, {
    method: "DELETE",
  });
}

export function leaveTeam(teamId: string) {
  return apiRequest<void>(`/teams/${teamId}/members/me`, {
    method: "DELETE",
  });
}

export function transferTeamOwnership(
  teamId: string,
  data: TransferTeamOwnershipInput,
) {
  return apiRequest<TransferTeamOwnershipResult>(`/teams/${teamId}/owner`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}
