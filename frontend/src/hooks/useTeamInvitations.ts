import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { SendTeamInvitationInput } from "../types/teamInvitation";
import {
  acceptTeamInvitation,
  cancelTeamInvitation,
  getMyTeamInvitations,
  getTeamInvitations,
  refuseTeamInvitation,
  resendTeamInvitation,
  sendTeamInvitation,
} from "../utils/teamInvitationApi";
import { teamKeys } from "./useTeams";

export const teamInvitationKeys = {
  all: ["team-invitations"] as const,
  teams: () => [...teamInvitationKeys.all, "team"] as const,
  team: (teamId: string) =>
    [...teamInvitationKeys.teams(), teamId] as const,
  received: () => [...teamInvitationKeys.all, "received"] as const,
};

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
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: teamInvitationKeys.team(teamId),
      });
    },
  });
}

export function useAcceptTeamInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (invitationId: string) =>
      acceptTeamInvitation(invitationId),
    onSuccess: (invitation) => {
      refreshInvitationQueries(queryClient, invitation.teamId);
      void queryClient.invalidateQueries({ queryKey: teamKeys.list() });
      void queryClient.invalidateQueries({ queryKey: teamKeys.directory() });
      void queryClient.invalidateQueries({
        queryKey: teamKeys.detail(invitation.teamId),
      });
      void queryClient.invalidateQueries({
        queryKey: teamKeys.members(invitation.teamId),
      });
    },
  });
}

export function useRefuseTeamInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (invitationId: string) =>
      refuseTeamInvitation(invitationId),
    onSuccess: (invitation) => {
      refreshInvitationQueries(queryClient, invitation.teamId);
    },
  });
}

export function useResendTeamInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (invitationId: string) =>
      resendTeamInvitation(invitationId),
    onSuccess: (invitation) => {
      void queryClient.invalidateQueries({
        queryKey: teamInvitationKeys.team(invitation.teamId),
      });
    },
  });
}

export function useCancelTeamInvitation(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (invitationId: string) =>
      cancelTeamInvitation(invitationId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: teamInvitationKeys.team(teamId),
      });
    },
  });
}

function refreshInvitationQueries(
  queryClient: QueryClient,
  teamId: string,
) {
  void queryClient.invalidateQueries({
    queryKey: teamInvitationKeys.team(teamId),
  });
  void queryClient.invalidateQueries({
    queryKey: teamInvitationKeys.received(),
  });
}
