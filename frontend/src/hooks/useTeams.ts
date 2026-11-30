import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type {
  CreateTeamInput,
  UpdateTeamInput,
  UpdateTeamMemberRoleInput,
} from "../types/team";
import {
  createTeam,
  deleteTeam,
  getTeam,
  getTeamHistory,
  getTeamMembers,
  getTeams,
  leaveTeam,
  removeTeamMember,
  updateTeam,
  updateTeamMemberRole,
} from "../utils/teamApi";
import {
  teamInvitationKeys,
  teamKeys,
} from "../queryKeys/teamQueryKeys";
import { authKeys } from "../utils/authApi";

export { teamKeys } from "../queryKeys/teamQueryKeys";

export function useTeams() {
  return useQuery({
    queryKey: teamKeys.list(),
    queryFn: getTeams,
  });
}

export function useTeamHistory() {
  return useQuery({
    queryKey: teamKeys.history(),
    queryFn: getTeamHistory,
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
    onSuccess: () => invalidateTeamCollections(queryClient),
  });
}

export function useUpdateTeam(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: UpdateTeamInput) => updateTeam(teamId, data),
    onSuccess: () =>
      Promise.all([
        invalidateTeamDetail(queryClient, teamId),
        invalidateTeamCollections(queryClient),
      ]),
  });
}

export function useDeleteTeam(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => deleteTeam(teamId),
    onSuccess: () => {
      removeTeamQueries(queryClient, teamId);
      return Promise.all([
        invalidateTeamCollections(queryClient),
        invalidateAllTeamInvitations(queryClient),
      ]);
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
    onSuccess: () => invalidateTeamQueries(queryClient, teamId),
  });
}

export function useRemoveTeamMember(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (userId: string) => removeTeamMember(teamId, userId),
    onSuccess: () =>
      Promise.all([
        invalidateTeamQueries(queryClient, teamId),
        invalidateTeamHistory(queryClient),
        invalidateAllTeamInvitations(queryClient),
        invalidateCurrentUser(queryClient),
      ]),
  });
}

export function useLeaveTeam(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => leaveTeam(teamId),
    onSuccess: () => {
      removeTeamQueries(queryClient, teamId);
      return Promise.all([
        invalidateTeamCollections(queryClient),
        invalidateTeamHistory(queryClient),
        invalidateAllTeamInvitations(queryClient),
        invalidateCurrentUser(queryClient),
      ]);
    },
  });
}

export async function invalidateTeamQueries(
  queryClient: QueryClient,
  teamId: string,
) {
  await Promise.all([
    invalidateTeamDetail(queryClient, teamId),
    invalidateTeamMembers(queryClient, teamId),
    invalidateTeamCollections(queryClient),
  ]);
}

async function invalidateTeamDetail(
  queryClient: QueryClient,
  teamId: string,
) {
  await queryClient.invalidateQueries({
    queryKey: teamKeys.detail(teamId),
    exact: true,
  });
}

async function invalidateTeamMembers(
  queryClient: QueryClient,
  teamId: string,
) {
  await queryClient.invalidateQueries({
    queryKey: teamKeys.members(teamId),
    exact: true,
  });
}

async function invalidateTeamCollections(queryClient: QueryClient) {
  await queryClient.invalidateQueries({
    queryKey: teamKeys.list(),
    exact: true,
  });
}

async function invalidateTeamHistory(queryClient: QueryClient) {
  await queryClient.invalidateQueries({
    queryKey: teamKeys.history(),
    exact: true,
  });
}

async function invalidateAllTeamInvitations(queryClient: QueryClient) {
  await queryClient.invalidateQueries({
    queryKey: teamInvitationKeys.all,
  });
}

async function invalidateCurrentUser(queryClient: QueryClient) {
  await queryClient.invalidateQueries({
    queryKey: authKeys.currentUser,
    exact: true,
  });
}

function removeTeamQueries(queryClient: QueryClient, teamId: string) {
  queryClient.removeQueries({ queryKey: teamKeys.detail(teamId) });
}
