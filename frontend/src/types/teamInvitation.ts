export type TeamInvitationStatus =
  | "PENDING"
  | "ACCEPTED"
  | "REFUSED";

export type TeamInvitationUser = {
  id: string;
  username: string;
  email: string;
  avatarUrl: string | null;
};

export type TeamInvitationTeam = {
  id: string;
  name: string;
};

export type TeamInvitation = {
  id: string;
  status: TeamInvitationStatus;
  teamId: string;
  inviterId: string;
  inviteeId: string;
  createdAt: string;
  updatedAt: string;
  respondedAt: string | null;
  team: TeamInvitationTeam;
  inviter: TeamInvitationUser;
  invitee: TeamInvitationUser;
};

export type SendTeamInvitationInput = {
  inviteeId: string;
};

export type TeamInvitationId = TeamInvitation["id"];
