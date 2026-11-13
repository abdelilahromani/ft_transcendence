import { CalendarClock } from "lucide-react";

import TaskStatus from "./TaskStatus";
import type { TeamRole } from "../../utils/mockAuth";
import type { Task, TaskStatus as Status } from "../../types/task";
import { canUpdateTaskStatus } from "../../utils/taskPermissions";

type Props = {
  tasks: Task[];
  currentUserId: string;
  memberships: Record<string, TeamRole>;
  onStatusChange: (taskId: string, status: Status) => void;
};

export default function TaskTable({
  tasks,
  currentUserId,
  memberships,
  onStatusChange,
}: Props) {
  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
      <table className="w-full min-w-[750px] text-left">
        <thead className="border-b border-gray-200 bg-gray-50">
          <tr className="font-mono text-[11px] uppercase tracking-widest text-gray-500">
            <th className="px-5 py-4 font-medium">Task</th>
            <th className="px-5 py-4 font-medium">Status</th>
            <th className="px-5 py-4 font-medium">Assignee</th>
            <th className="px-5 py-4 font-medium">Deadline</th>
            <th className="px-5 py-4 font-medium">Team</th>
          </tr>
        </thead>

        <tbody>
          {tasks.map((task) => (
            <tr
              key={task.id}
              className="border-t border-gray-200 transition-colors hover:bg-gray-50"
            >
              <td className="px-5 py-4">
                <p className="font-mono text-xs text-gray-400">
                  {task.id.slice(0, 8)}
                </p>

                <p className="mt-1 text-sm font-bold text-[#19192f]">
                  {task.title}
                </p>
              </td>

              <td className="px-5 py-4">
                <TaskStatus
                  status={task.status}
                  editable={canUpdateTaskStatus(
                    task,
                    currentUserId,
                    memberships[task.teamId],
                  )}
                  onChange={(status) => onStatusChange(task.id, status)}
                />
              </td>

              <td className="px-5 py-4 text-sm text-[#19192f]">
                {task.assigneeId ?? "Unassigned"}
              </td>

              <td className="px-5 py-4 text-sm text-gray-600">
                {task.deadline ? (
                  <span className="flex items-center gap-2">
                    <CalendarClock size={16} />
                    {new Date(task.deadline).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                    })}
                  </span>
                ) : (
                  "—"
                )}
              </td>

              <td className="px-5 py-4 text-sm text-gray-600">{task.teamId}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {tasks.length === 0 && (
        <p className="px-5 py-10 text-center text-sm text-gray-500">
          No tasks found.
        </p>
      )}
    </div>
  );
}
