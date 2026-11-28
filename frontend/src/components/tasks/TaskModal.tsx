import type { Task, TaskStatus, TasksResponse } from "../../types/task";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getApiFieldError,
  getApiFormError,
  apiRequest,
} from "../../utils/apiClient";
import { X } from "lucide-react";
import { useState } from "react";

type Props = {
  task?: Task | null;
  teams: TasksResponse["filters"]["teams"];
  assignees: TasksResponse["filters"]["assignees"];
  currentUserId: string;
  onClose: () => void;
};

export default function TaskModal({
  task,
  teams,
  assignees,
  currentUserId,
  onClose,
}: Props) {
  const queryClient = useQueryClient();
  const isEdit = !!task;

  const role = teams.find((t) => t.id === task?.teamId)?.role;
  const canManage = role === "OWNER" || role === "MANAGER";
  const canEditStatus = canManage || task?.assigneeId === currentUserId;

  const allowedTeams = teams.filter(
    (t) => t.role === "OWNER" || t.role === "MANAGER",
  );

  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [teamId, setTeamId] = useState(
    task?.teamId ?? allowedTeams[0]?.id ?? "",
  );
  const [assigneeId, setAssigneeId] = useState(task?.assigneeId ?? "");
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? "TODO");
  const [deadline, setDeadline] = useState(task?.deadline?.slice(0, 10) ?? "");

  const teamAssignees = assignees.filter((user) =>
    user.memberships.some((member) => member.teamId === teamId),
  );

  const now = new Date();
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);

  const inputClass =
    "w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-orange-500 disabled:bg-gray-50 disabled:text-gray-500";

  const saveTask = useMutation({
    mutationFn: () => {
      const body =
        isEdit && !canManage
          ? { status }
          : {
              title: title.trim(),
              description,
              status,
              assigneeId: assigneeId || null,
              deadline: deadline
                ? new Date(`${deadline}T12:00:00Z`).toISOString()
                : null,
              ...(!isEdit ? { teamId } : {}),
            };

      return apiRequest(isEdit ? `/tasks/${task!.id}` : "/tasks", {
        method: isEdit ? "PUT" : "POST",
        body: JSON.stringify(body),
      });
    },

    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      onClose();
    },
  });

  const formError = getApiFormError(saveTask.error);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEdit ? "Edit task" : "Create task"}
        className="w-full max-w-xl overflow-hidden rounded-xl bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-gray-200 p-5">
          <h2 className="text-lg font-bold">
            {isEdit ? "Edit task" : "Create task"}
          </h2>

          <button type="button" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <form
          className="max-h-[75vh] space-y-4 overflow-y-auto p-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!isEdit || canEditStatus) {
              saveTask.reset();
              saveTask.mutate();
            }
          }}
        >
          <div>
            <label className="mb-1 block text-sm font-medium">Title</label>
            <input
              required
              disabled={isEdit && !canManage}
              className={inputClass}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                saveTask.reset();
              }}
              placeholder="Task title"
            />

            {getApiFieldError(saveTask.error, "title") && (
              <p className="mt-1 text-xs text-red-600">
                {getApiFieldError(saveTask.error, "title")}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">
              Description
            </label>
            <textarea
              rows={3}
              disabled={isEdit && !canManage}
              className={inputClass}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                saveTask.reset();
              }}
              placeholder="Task description"
            />

            {getApiFieldError(saveTask.error, "description") && (
              <p className="mt-1 text-xs text-red-600">
                {getApiFieldError(saveTask.error, "description")}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium">Team</label>
              <select
                required
                disabled={isEdit}
                className={inputClass}
                value={teamId}
                onChange={(e) => {
                  setTeamId(e.target.value);
                  setAssigneeId("");
                  saveTask.reset();
                }}
              >
                {isEdit ? (
                  <option value={task.teamId}>{task.team.name}</option>
                ) : (
                  allowedTeams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))
                )}
              </select>

              {getApiFieldError(saveTask.error, "teamId") && (
                <p className="mt-1 text-xs text-red-600">
                  {getApiFieldError(saveTask.error, "teamId")}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium">Status</label>
              <select
                disabled={isEdit && !canEditStatus}
                className={inputClass}
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value as TaskStatus);
                  saveTask.reset();
                }}
              >
                <option value="TODO">To do</option>
                <option value="IN_PROGRESS">In progress</option>
                <option value="DONE">Done</option>
              </select>

              {getApiFieldError(saveTask.error, "status") && (
                <p className="mt-1 text-xs text-red-600">
                  {getApiFieldError(saveTask.error, "status")}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium">Assignee</label>
              <select
                disabled={isEdit && !canManage}
                className={inputClass}
                value={assigneeId}
                onChange={(e) => {
                  setAssigneeId(e.target.value);
                  saveTask.reset();
                }}
              >
                <option value="">Unassigned</option>
                {teamAssignees.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.username}
                  </option>
                ))}
              </select>

              {getApiFieldError(saveTask.error, "assigneeId") && (
                <p className="mt-1 text-xs text-red-600">
                  {getApiFieldError(saveTask.error, "assigneeId")}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium">Deadline</label>
              <input
                type="date"
                min={today}
                disabled={isEdit && !canManage}
                className={inputClass}
                value={deadline}
                onChange={(e) => {
                  setDeadline(e.target.value);
                  saveTask.reset();
                }}
              />

              {getApiFieldError(saveTask.error, "deadline") && (
                <p className="mt-1 text-xs text-red-600">
                  {getApiFieldError(saveTask.error, "deadline")}
                </p>
              )}
            </div>
          </div>

          {saveTask.isError && formError && (
            <p
              role="alert"
              className="rounded-md bg-red-50 p-3 text-sm text-red-600"
            >
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-gray-300 px-4 py-2 text-sm"
            >
              Cancel
            </button>

            {(!isEdit || canEditStatus) && (
              <button
                type="submit"
                disabled={saveTask.isPending || (!isEdit && !teamId)}
                className="rounded-md bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-50"
              >
                {saveTask.isPending
                  ? "Saving..."
                  : isEdit
                    ? "Save changes"
                    : "Create task"}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
