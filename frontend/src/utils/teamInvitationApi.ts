import type {
  SendTeamInvitationInput,
  TeamInvitation,
} from "../types/teamInvitation";
import { apiRequest } from "./apiClient";

export function sendTeamInvitation(
  teamId: string,
  data: SendTeamInvitationInput,
) {
  return apiRequest<TeamInvitation>(
    `/teams/${teamId}/invitations`,
    {
      method: "POST",
      body: JSON.stringify(data),
    },
  );
}

export function getTeamInvitations(teamId: string) {
  return apiRequest<TeamInvitation[]>(
    `/teams/${teamId}/invitations`,
  );
}

export function getMyTeamInvitations() {
  return apiRequest<TeamInvitation[]>("/team-invitations/me");
}

export function acceptTeamInvitation(invitationId: string) {
  return apiRequest<TeamInvitation>(
    `/team-invitations/${invitationId}/accept`,
    { method: "PATCH" },
  );
}

export function refuseTeamInvitation(invitationId: string) {
  return apiRequest<TeamInvitation>(
    `/team-invitations/${invitationId}/refuse`,
    { method: "PATCH" },
  );
}

export function resendTeamInvitation(invitationId: string) {
  return apiRequest<TeamInvitation>(
    `/team-invitations/${invitationId}/resend`,
    { method: "PATCH" },
  );
}

export function cancelTeamInvitation(invitationId: string) {
  return apiRequest<void>(`/team-invitations/${invitationId}`, {
    method: "DELETE",
  });
}
