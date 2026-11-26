import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type {
  CreateTeamInput,
  TransferTeamOwnershipInput,
  UpdateTeamInput,
  UpdateTeamMemberRoleInput,
} from "../types/team";
import {
  createTeam,
  deleteTeam,
  getTeam,
  getTeamDirectory,
  getTeamMembers,
  getTeams,
  leaveTeam,
  removeTeamMember,
  transferTeamOwnership,
  updateTeam,
  updateTeamMemberRole,
} from "../utils/teamApi";

export const teamKeys = {
  all: ["teams"] as const,
  list: () => [...teamKeys.all, "list"] as const,
  directory: () => [...teamKeys.all, "directory"] as const,
  detail: (teamId: string) => [...teamKeys.all, "detail", teamId] as const,
  members: (teamId: string) =>
    [...teamKeys.detail(teamId), "members"] as const,
};

export function useTeams() {
  return useQuery({
    queryKey: teamKeys.list(),
    queryFn: getTeams,
  });
}

export function useTeamDirectory() {
  return useQuery({
    queryKey: teamKeys.directory(),
    queryFn: getTeamDirectory,
  });
}

export function useTeam(teamId: string) {
  return useQuery({
    queryKey: teamKeys.detail(teamId),
    queryFn: () => getTeam(teamId),
    enabled: Boolean(teamId),
  });
}

export function useTeamMembers(teamId: string, enabled = true) {
  return useQuery({
    queryKey: teamKeys.members(teamId),
    queryFn: () => getTeamMembers(teamId),
    enabled: Boolean(teamId) && enabled,
  });
}

export function useCreateTeam() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateTeamInput) => createTeam(data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: teamKeys.list() });
      void queryClient.invalidateQueries({ queryKey: teamKeys.directory() });
    },
  });
}

export function useUpdateTeam(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: UpdateTeamInput) => updateTeam(teamId, data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: teamKeys.detail(teamId) });
      void queryClient.invalidateQueries({ queryKey: teamKeys.list() });
      void queryClient.invalidateQueries({ queryKey: teamKeys.directory() });
    },
  });
}

export function useDeleteTeam(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => deleteTeam(teamId),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: teamKeys.detail(teamId) });
      void queryClient.invalidateQueries({ queryKey: teamKeys.list() });
      void queryClient.invalidateQueries({ queryKey: teamKeys.directory() });
    },
  });
}

export function useUpdateTeamMemberRole(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ userId, data }: {
      userId: string;
      data: UpdateTeamMemberRoleInput;
    }) => updateTeamMemberRole(teamId, userId, data),
    onSuccess: () => refreshTeam(queryClient, teamId),
  });
}

export function useRemoveTeamMember(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (userId: string) => removeTeamMember(teamId, userId),
    onSuccess: () => refreshTeam(queryClient, teamId),
  });
}

export function useLeaveTeam(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => leaveTeam(teamId),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: teamKeys.detail(teamId) });
      void queryClient.invalidateQueries({ queryKey: teamKeys.list() });
      void queryClient.invalidateQueries({ queryKey: teamKeys.directory() });
    },
  });
}

export function useTransferTeamOwnership(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: TransferTeamOwnershipInput) =>
      transferTeamOwnership(teamId, data),
    onSuccess: () => refreshTeam(queryClient, teamId),
  });
}

function refreshTeam(
  queryClient: ReturnType<typeof useQueryClient>,
  teamId: string,
) {
  void queryClient.invalidateQueries({ queryKey: teamKeys.detail(teamId) });
  void queryClient.invalidateQueries({ queryKey: teamKeys.list() });
  void queryClient.invalidateQueries({ queryKey: teamKeys.directory() });
}
