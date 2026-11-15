import type { Task } from "../types/task";

export type TasksResponse = {
  tasks: Task[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export async function getTasks(): Promise<TasksResponse> {
  const res = await fetch("/api/tasks", {
    credentials: "include",
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch tasks (${res.status})`);
  }

  return res.json();
}
