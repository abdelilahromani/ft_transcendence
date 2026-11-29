import type {
  SendTeamInvitationInput,
  TeamInvitation,
  TeamInvitationId,
} from "../types/teamInvitation";
import { apiRequest } from "./apiClient";

export function sendTeamInvitation(
  teamId: string,
  data: SendTeamInvitationInput,
): Promise<TeamInvitation> {
  return apiRequest<TeamInvitation>(
    `/teams/${teamId}/invitations`,
    {
      method: "POST",
      body: JSON.stringify(data),
    },
  );
}

export function getTeamInvitations(teamId: string): Promise<TeamInvitation[]> {
  return apiRequest<TeamInvitation[]>(
    `/teams/${teamId}/invitations`,
  );
}

export function getMyTeamInvitations(): Promise<TeamInvitation[]> {
  return apiRequest<TeamInvitation[]>("/team-invitations/me");
}

export function acceptTeamInvitation(
  invitationId: TeamInvitationId,
): Promise<TeamInvitation> {
  return apiRequest<TeamInvitation>(
    `/team-invitations/${invitationId}/accept`,
    { method: "PATCH" },
  );
}

export function refuseTeamInvitation(
  invitationId: TeamInvitationId,
): Promise<TeamInvitation> {
  return apiRequest<TeamInvitation>(
    `/team-invitations/${invitationId}/refuse`,
    { method: "PATCH" },
  );
}

export function resendTeamInvitation(
  invitationId: TeamInvitationId,
): Promise<TeamInvitation> {
  return apiRequest<TeamInvitation>(
    `/team-invitations/${invitationId}/resend`,
    { method: "PATCH" },
  );
}

export function cancelTeamInvitation(
  invitationId: TeamInvitationId,
): Promise<void> {
  return apiRequest<void>(`/team-invitations/${invitationId}`, {
    method: "DELETE",
  });
}
