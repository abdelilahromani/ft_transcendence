import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type {
  SendTeamInvitationInput,
  TeamInvitationId,
} from "../types/teamInvitation";
import {
  acceptTeamInvitation,
  cancelTeamInvitation,
  getMyTeamInvitations,
  getTeamInvitations,
  refuseTeamInvitation,
  resendTeamInvitation,
  sendTeamInvitation,
} from "../utils/teamInvitationApi";
import { teamInvitationKeys } from "../queryKeys/teamQueryKeys";
import { invalidateTeamQueries } from "./useTeams";

export { teamInvitationKeys } from "../queryKeys/teamQueryKeys";

export function useTeamInvitations(
  teamId: string,
  enabled = true,
) {
  return useQuery({
    queryKey: teamInvitationKeys.team(teamId),
    queryFn: () => getTeamInvitations(teamId),
    enabled: Boolean(teamId) && enabled,
  });
}

export function useMyTeamInvitations() {
  return useQuery({
    queryKey: teamInvitationKeys.received(),
    queryFn: getMyTeamInvitations,
  });
}

export function useSendTeamInvitation(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: SendTeamInvitationInput) =>
      sendTeamInvitation(teamId, data),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: teamInvitationKeys.team(teamId),
        exact: true,
      }),
  });
}

export function useAcceptTeamInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (invitationId: TeamInvitationId) =>
      acceptTeamInvitation(invitationId),
    onSuccess: (invitation) =>
      Promise.all([
        refreshInvitationQueries(queryClient, invitation.teamId),
        invalidateTeamQueries(queryClient, invitation.teamId),
      ]),
  });
}

export function useRefuseTeamInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (invitationId: TeamInvitationId) =>
      refuseTeamInvitation(invitationId),
    onSuccess: (invitation) =>
      refreshInvitationQueries(queryClient, invitation.teamId),
  });
}

export function useResendTeamInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (invitationId: TeamInvitationId) =>
      resendTeamInvitation(invitationId),
    onSuccess: (invitation) =>
      refreshInvitationQueries(queryClient, invitation.teamId),
  });
}

export function useCancelTeamInvitation(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (invitationId: TeamInvitationId) =>
      cancelTeamInvitation(invitationId),
    onSuccess: () => refreshInvitationQueries(queryClient, teamId),
  });
}

async function refreshInvitationQueries(
  queryClient: QueryClient,
  teamId: string,
) {
  await Promise.all([
    queryClient.invalidateQueries({
      queryKey: teamInvitationKeys.team(teamId),
      exact: true,
    }),
    queryClient.invalidateQueries({
      queryKey: teamInvitationKeys.received(),
      exact: true,
    }),
  ]);
}
