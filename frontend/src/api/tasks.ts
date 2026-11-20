import type { TaskFilters, TasksResponse } from "../types/task";

export async function getTasks(
  filters: TaskFilters = {},
): Promise<TasksResponse> {
  const params = new URLSearchParams();

  if (filters.search) params.set("search", filters.search);
  if (filters.teamId) params.set("teamId", filters.teamId);
  if (filters.assigneeId) params.set("assigneeId", filters.assigneeId);
  if (filters.status) params.set("status", filters.status);
  if (filters.deadlineFrom) params.set("deadlineFrom", filters.deadlineFrom);
  if (filters.deadlineTo) params.set("deadlineTo", filters.deadlineTo);
  if (filters.sort) params.set("sort", filters.sort);
  if (filters.order) params.set("order", filters.order);

  params.set("page", String(filters.page ?? 1));
  params.set("limit", String(filters.limit ?? 10));

  const res = await fetch(`/api/tasks?${params}`, {
    credentials: "include",
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch tasks (${res.status})`);
  }

  return res.json();
}
