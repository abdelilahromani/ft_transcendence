import type {
  CreatedTeam,
  CreateTeamInput,
  Team,
  TeamDetail,
  TeamHistoryEntry,
  TeamHistoryResponse,
  TeamMember,
  TeamMembersResponse,
  TeamRecord,
  TeamsResponse,
  UpdateTeamInput,
  UpdateTeamMemberRoleInput,
} from "../types/team";

import { apiRequest } from "./apiClient";

export async function getTeams(): Promise<Team[]> {
  const result = await apiRequest<TeamsResponse>("/teams");
  return result.teams;
}

export async function getTeamHistory(): Promise<TeamHistoryEntry[]> {
  const result = await apiRequest<TeamHistoryResponse>("/teams/history");
  return result.history;
}

export function getTeam(teamId: string): Promise<TeamDetail> {
  return apiRequest<TeamDetail>(`/teams/${teamId}`);
}

export async function getTeamMembers(teamId: string): Promise<TeamMember[]> {
  const result = await apiRequest<TeamMembersResponse>(
    `/teams/${teamId}/members`,
  );
  return result.members;
}

export function createTeam(data: CreateTeamInput): Promise<CreatedTeam> {
  return apiRequest<CreatedTeam>("/teams", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function updateTeam(
  teamId: string,
  data: UpdateTeamInput,
): Promise<TeamRecord> {
  return apiRequest<TeamRecord>(`/teams/${teamId}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export function deleteTeam(teamId: string): Promise<void> {
  return apiRequest<void>(`/teams/${teamId}`, {
    method: "DELETE",
  });
}

export function updateTeamMemberRole(
  teamId: string,
  userId: string,
  data: UpdateTeamMemberRoleInput,
): Promise<TeamMember> {
  return apiRequest<TeamMember>(`/teams/${teamId}/members/${userId}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export function removeTeamMember(
  teamId: string,
  userId: string,
): Promise<void> {
  return apiRequest<void>(`/teams/${teamId}/members/${userId}`, {
    method: "DELETE",
  });
}

export function leaveTeam(teamId: string): Promise<void> {
  return apiRequest<void>(`/teams/${teamId}/members/me`, {
    method: "DELETE",
  });
}
