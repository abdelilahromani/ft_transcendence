import type { TeamRole } from "./team";

export type TaskStatus = "TODO" | "IN_PROGRESS" | "DONE";
export type TeamTaskAccess = TeamRole | "ADMIN";

export type TaskUser = {
  id: string;
  username: string;
  avatarUrl: string | null;
};

export type TaskTeam = {
  id: string;
  name: string;
};

export type Task = {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  deadline: string | null;
  teamId: string;
  assigneeId: string | null;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
  team: TaskTeam;
  assignee: TaskUser | null;
};

export type TaskFilters = {
  search?: string;
  status?: TaskStatus;
  teamId?: string;
  assigneeId?: string;
  deadlineFrom?: string;
  deadlineTo?: string;
  sort?: "deadline" | "createdAt" | "updatedAt" | "title";
  order?: "asc" | "desc";
  page?: number;
  limit?: number;
};

export type TasksResponse = {
  tasks: Task[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  filters: {
    teams: {
      id: string;
      name: string;
      role: TeamRole | null;
      isTeamAdmin: boolean;
    }[];
    assignees: (TaskUser & {
      memberships: { teamId: string }[];
    })[];
  };
};

export type CreateTaskInput = {
  title: string;
  teamId: string;
  description?: string;
  status?: TaskStatus;
  deadline?: string;
  assigneeId?: string;
};

export type UpdateTaskInput = Partial<Omit<CreateTaskInput, "teamId">>;
