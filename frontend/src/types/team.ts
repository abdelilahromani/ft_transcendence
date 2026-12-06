export type TeamRole = "MANAGER" | "MEMBER";

export type TeamPermissions = {
  canEditTeam: boolean;
  canDeleteTeam: boolean;
  canInvite: boolean;
  canManageInvitations: boolean;
  canAssignRoles: boolean;
  canRemoveMembers: boolean;
};

export type TeamAccess = {
  isTeamAdmin: boolean;
  role: TeamRole | null;
  joinedAt: string | null;
  permissions: TeamPermissions;
};

export type TeamRecord = {
  id: string;
  name: string;
  description: string | null;
  createdById: string | null;
  adminId: string;
  createdAt: string;
  updatedAt: string;
};

export type Team = TeamRecord & TeamAccess & {
  memberCount: number;
  memberPreviews: TeamMemberPreview[];
};

export type TeamMemberPreview = {
  userId: string;
  username: string;
  avatarUrl: string | null;
};

export type TeamAdminSummary = {
  userId: string;
  username: string;
  email?: string;
  avatarUrl: string | null;
};

export type TeamDetail = TeamRecord & TeamAccess & {
  memberCount: number;
  admin: TeamAdminSummary;
};

export type CreatedTeam = TeamRecord;

export type TeamsResponse = {
  teams: Team[];
};

export type TeamMember = {
  userId: string;
  username: string;
  email?: string;
  avatarUrl: string | null;
  role: TeamRole;
  joinedAt: string;
};

export type TeamMembersResponse = {
  members: TeamMember[];
};

export type TeamMembershipEndReason = "LEFT" | "REMOVED";

export type TeamHistoryTeam = {
  id: string;
  name: string;
  description: string | null;
  isDeleted: boolean;
};

export type TeamHistoryEndedBy = {
  userId: string;
  username: string;
  avatarUrl: string | null;
};

export type TeamHistoryEntry = {
  id: string;
  previousRole: TeamRole;
  joinedAt: string;
  endedAt: string;
  endedReason: TeamMembershipEndReason;
  team: TeamHistoryTeam;
  endedBy: TeamHistoryEndedBy | null;
};

export type TeamHistoryResponse = {
  history: TeamHistoryEntry[];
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
  role: TeamRole;
};
