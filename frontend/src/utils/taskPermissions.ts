import type { Task } from "../types/task";
import type { TeamRole } from "./mockAuth";

export function canUpdateTaskStatus(
  task: Task,
  userId: string,
  role?: TeamRole,
): boolean {
  if (!role) return false;

  if (role === "OWNER" || role === "MANAGER") {
    return true;
  }

  return task.assigneeId === userId;
}

export function canManageTask(role?: TeamRole): boolean {
  return role === "OWNER" || role === "MANAGER";
}
