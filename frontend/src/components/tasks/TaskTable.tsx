import TaskStatus from "./TaskStatus";
import { CalendarClock } from "lucide-react";
import type {
  Task,
  TaskStatus as Status,
  TeamTaskAccess,
} from "../../types/task";
import { canUpdateTaskStatus } from "../../utils/taskPermissions";

type Props = {
  tasks: Task[];
  currentUserId: string;
  memberships: Record<string, TeamTaskAccess>;
  onStatusChange: (taskId: string, status: Status) => void;
  onTaskClick: (task: Task) => void;
};

export default function TaskTable({
  tasks,
  currentUserId,
  memberships,
  onStatusChange,
  onTaskClick,
}: Props) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[740px] text-left">
        <thead className="border-b border-ink-200 bg-ink-50">
          <tr className="font-mono text-[11px] uppercase tracking-widest text-ink-500">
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
              className="border-t border-ink-200 transition-colors hover:bg-ink-50"
            >
              <td className="px-5 py-4 max-w-56">
                <button
                  className="mt-1 cursor-pointer text-left text-sm font-bold hover:text-brand-700 hover:underline"
                  onClick={() => onTaskClick(task)}
                >
                  {task.title}
                </button>
              </td>

              <td className="px-5 py-4 w-36">
                <TaskStatus
                  label={`Status of ${task.title}`}
                  status={task.status}
                  editable={
                    task.assigneeId === currentUserId ||
                    canUpdateTaskStatus(
                      task,
                      currentUserId,
                      memberships[task.teamId],
                    )
                  }
                  onChange={(status) => onStatusChange(task.id, status)}
                />
              </td>

              <td className="px-5 py-4 text-sm">
                {task.assignee ? (
                  <div className="flex items-center gap-2.5">
                    <img
                      src={task.assignee.avatarUrl ?? ""}
                      alt={task.assignee.username}
                      className="h-7 w-7 rounded-full object-cover"
                    />

                    <span className="whitespace-nowrap font-medium text-ink-900">
                      {task.assignee.username}
                    </span>
                  </div>
                ) : (
                  <span className="text-ink-400">Unassigned</span>
                )}
              </td>

              <td className="px-5 py-4 text-sm text-ink-600">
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

              <td className="px-5 py-4 text-sm text-ink-600">
                {task.team?.name}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {tasks.length === 0 && (
        <p className="px-5 py-10 text-center text-sm text-ink-500">
          No tasks found.
        </p>
      )}
    </div>
  );
}
