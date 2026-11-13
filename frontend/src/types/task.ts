export type TaskStatus = "TODO" | "IN_PROGRESS" | "DONE";

export type Task = {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  deadline: string | null;
  teamId: string;
  assigneeId: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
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
