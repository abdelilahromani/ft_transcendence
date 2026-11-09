import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { teamUiApi } from "./TeamUiApi";
import type {
  TeamUiAddMemberInput,
  TeamUiCreateTeamInput,
  TeamUiTransferOwnershipInput,
  TeamUiUpdateRoleInput,
  TeamUiUpdateTeamInput,
} from "./TeamUiTypes";

export const teamUiQueryKeys = {
  all: ["team-ui"] as const,
  currentUser: ["team-ui", "current-user"] as const,
  teams: ["team-ui", "teams"] as const,
  team: (teamId: string) => ["team-ui", "teams", teamId] as const,
  members: (teamId: string) =>
    ["team-ui", "teams", teamId, "members"] as const,
};

export function useTeamUiCurrentUserQuery() {
  return useQuery({
    queryKey: teamUiQueryKeys.currentUser,
    queryFn: teamUiApi.getCurrentUser,
  });
}

export function useTeamUiTeamsQuery() {
  return useQuery({
    queryKey: teamUiQueryKeys.teams,
    queryFn: teamUiApi.getTeams,
  });
}

export function useTeamUiTeamQuery(teamId: string) {
  return useQuery({
    queryKey: teamUiQueryKeys.team(teamId),
    queryFn: () => teamUiApi.getTeam(teamId),
    enabled: Boolean(teamId),
  });
}

export function useTeamUiMembersQuery(teamId: string) {
  return useQuery({
    queryKey: teamUiQueryKeys.members(teamId),
    queryFn: () => teamUiApi.getMembers(teamId),
    enabled: Boolean(teamId),
  });
}

export function useTeamUiCreateTeamMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: TeamUiCreateTeamInput) => teamUiApi.createTeam(data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: teamUiQueryKeys.teams });
    },
  });
}

export function useTeamUiUpdateTeamMutation(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: TeamUiUpdateTeamInput) =>
      teamUiApi.updateTeam(teamId, data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: teamUiQueryKeys.teams });
      void queryClient.invalidateQueries({
        queryKey: teamUiQueryKeys.team(teamId),
      });
    },
  });
}

export function useTeamUiDeleteTeamMutation(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => teamUiApi.deleteTeam(teamId),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: teamUiQueryKeys.team(teamId) });
      void queryClient.invalidateQueries({ queryKey: teamUiQueryKeys.teams });
    },
  });
}

export function useTeamUiAddMemberMutation(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: TeamUiAddMemberInput) =>
      teamUiApi.addMember(teamId, data),
    onSuccess: () => refreshTeamUiTeam(queryClient, teamId),
  });
}

export function useTeamUiUpdateRoleMutation(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      userId,
      data,
    }: {
      userId: string;
      data: TeamUiUpdateRoleInput;
    }) => teamUiApi.updateMemberRole(teamId, userId, data),
    onSuccess: () => refreshTeamUiTeam(queryClient, teamId),
  });
}

export function useTeamUiRemoveMemberMutation(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (userId: string) => teamUiApi.removeMember(teamId, userId),
    onSuccess: () => refreshTeamUiTeam(queryClient, teamId),
  });
}

export function useTeamUiTransferOwnershipMutation(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: TeamUiTransferOwnershipInput) =>
      teamUiApi.transferOwnership(teamId, data),
    onSuccess: () => refreshTeamUiTeam(queryClient, teamId),
  });
}

export function useTeamUiLeaveTeamMutation(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => teamUiApi.leaveTeam(teamId),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: teamUiQueryKeys.team(teamId) });
      void queryClient.invalidateQueries({ queryKey: teamUiQueryKeys.teams });
    },
  });
}

function refreshTeamUiTeam(queryClient: QueryClient, teamId: string) {
  void queryClient.invalidateQueries({
    queryKey: teamUiQueryKeys.members(teamId),
  });
  void queryClient.invalidateQueries({
    queryKey: teamUiQueryKeys.team(teamId),
  });
  void queryClient.invalidateQueries({ queryKey: teamUiQueryKeys.teams });
}
