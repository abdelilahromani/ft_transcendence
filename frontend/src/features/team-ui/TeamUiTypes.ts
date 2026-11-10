export type TeamUiRole = "OWNER" | "MANAGER" | "MEMBER";
export type TeamUiGlobalRole = "ADMIN" | "MODERATOR" | "USER" | "GUEST";

export type TeamUiCurrentUser = {
  id: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  globalRole: TeamUiGlobalRole;
  createdAt: string;
};

export type TeamUiBaseTeam = {
  id: string;
  name: string;
  description: string | null;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
};

export type TeamUiTeam = TeamUiBaseTeam & {
  role: TeamUiRole;
  joinedAt: string;
  memberCount: number;
};

export type TeamUiCreatedTeam = TeamUiBaseTeam & {
  role: "OWNER";
};

export type TeamUiMember = {
  userId: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  role: TeamUiRole;
  joinedAt: string;
};

export type TeamUiCreateTeamInput = {
  name: string;
  description?: string;
};

export type TeamUiUpdateTeamInput = {
  name?: string;
  description?: string | null;
};

export type TeamUiAddMemberInput =
  | { username: string }
  | { email: string };

export type TeamUiUpdateRoleInput = {
  role: Exclude<TeamUiRole, "OWNER">;
};

export type TeamUiTransferOwnershipInput = {
  userId: string;
};

export type TeamUiOwnershipResult = {
  previousOwner: {
    userId: string;
    role: "MANAGER";
  };
  owner: {
    userId: string;
    role: "OWNER";
  };
};

export type TeamUiTeamsResponse = {
  teams: TeamUiTeam[];
};

export type TeamUiMembersResponse = {
  members: TeamUiMember[];
};
