export type TeamRole = "OWNER" | "MANAGER" | "MEMBER";

export type TeamRecord = {
  id: string;
  name: string;
  description: string | null;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Team = TeamRecord & {
  role: TeamRole;
  joinedAt: string;
  memberCount: number;
};

export type TeamDirectoryMember = {
  userId: string;
  username: string;
  avatarUrl: string | null;
};

export type TeamDirectoryItem = TeamRecord & {
  role: TeamRole | null;
  joinedAt: string | null;
  memberCount: number;
  openTaskCount: number;
  memberPreview: TeamDirectoryMember[];
};

export type CreatedTeam = TeamRecord & {
  role: "OWNER";
};

export type TeamMember = {
  userId: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  role: TeamRole;
  joinedAt: string;
};

export type CreateTeamInput = {
  name: string;
  description?: string;
};

export type UpdateTeamInput = {
  name?: string;
  description?: string | null;
};

export type UpdateTeamMemberRoleInput = {
  role: Exclude<TeamRole, "OWNER">;
};

export type TransferTeamOwnershipInput = {
  userId: string;
};

export type TransferTeamOwnershipResult = {
  previousOwner: {
    userId: string;
    role: "MANAGER";
  };
  owner: {
    userId: string;
    role: "OWNER";
  };
};
