import { X, CalendarDays } from "lucide-react";
import type { Task } from "../../types/task";
import type { TeamRole } from "../../types/team";

type Props = {
  task: Task;
  role?: TeamRole;
  currentUserId: string;
  onClose: () => void;
  onEdit: () => void;
};

export default function TaskDetails({
  task,
  role,
  currentUserId,
  onClose,
  onEdit,
}: Props) {
  const canManage = role === "OWNER" || role === "MANAGER";
  const canEdit = canManage || task.assigneeId === currentUserId;

  const statusLabels = {
    TODO: "To do",
    IN_PROGRESS: "In progress",
    DONE: "Done",
  };

  const statusColors = {
    TODO: "bg-gray-100 text-gray-700",
    IN_PROGRESS: "bg-blue-100 text-blue-700",
    DONE: "bg-green-100 text-green-700",
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Task details"
        className="w-full max-w-2xl overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
          <h2 className="text-lg font-bold text-gray-900">Task details</h2>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="cursor-pointer text-gray-500 hover:text-gray-900"
          >
            <X size={20} />
          </button>
        </div>

        <div className="grid gap-8 p-6 sm:grid-cols-[1fr_180px]">
          <div>
            <h3 className="text-xl font-bold text-gray-900">{task.title}</h3>

            <p className="mt-3 whitespace-pre-wrap text-sm text-gray-600">
              {task.description || "No description provided."}
            </p>
          </div>

          <div className="space-y-5">
            <div>
              <p className="mb-1 text-xs font-medium tracking-wider text-gray-500">
                STATUS
              </p>
              <span
                className={`inline-block rounded-md px-2.5 py-1 text-xs font-semibold ${statusColors[task.status]}`}
              >
                {statusLabels[task.status]}
              </span>
            </div>

            <div>
              <p className="mb-1 text-xs font-medium tracking-wider text-gray-500">
                TEAM
              </p>
              <p className="text-sm font-medium">{task.team.name}</p>
            </div>

            <div>
              <p className="mb-1 text-xs font-medium tracking-wider text-gray-500">
                ASSIGNEE
              </p>
              <p className="text-sm font-medium">
                {task.assignee?.username ?? "Unassigned"}
              </p>
            </div>

            <div>
              <p className="mb-1 text-xs font-medium tracking-wider text-gray-500">
                DEADLINE
              </p>

              <div className="flex items-center gap-2 text-sm">
                <CalendarDays size={15} className="text-gray-500" />
                {task.deadline
                  ? new Date(task.deadline).toLocaleDateString()
                  : "No deadline"}
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3 border-t border-gray-200 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md border border-gray-300 px-4 py-2 text-sm font-semibold hover:bg-gray-50"
          >
            Close
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="cursor-pointer rounded-md bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600"
            >
              {canManage ? "Edit task" : "Change status"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
