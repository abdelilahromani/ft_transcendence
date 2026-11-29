import type { Task } from "../types/task";
import type { TeamTaskAccess } from "../types/task";

export function canUpdateTaskStatus(
  task: Task,
  userId: string,
  role?: TeamTaskAccess,
): boolean {
  if (!role) return false;

  if (role === "ADMIN" || role === "MANAGER") {
    return true;
  }

  return task.assigneeId === userId;
}

export function canManageTask(role?: TeamTaskAccess): boolean {
  return role === "ADMIN" || role === "MANAGER";
}
