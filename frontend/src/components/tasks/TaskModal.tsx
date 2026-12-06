import type { Task, TaskStatus, TasksResponse } from "../../types/task";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { X } from "lucide-react";
import {
  apiRequest,
  getApiFieldErrors,
  getApiFormError,
} from "../../utils/apiClient";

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
  const canManage =
    teams.find((team) => team.id === task?.teamId)?.isTeamAdmin ||
    role === "MANAGER";
  const canEditStatus = canManage || task?.assigneeId === currentUserId;

  const allowedTeams = teams.filter(
    (team) => team.isTeamAdmin || team.role === "MANAGER",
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

  const today = new Date().toISOString().slice(0, 10);

  const saveTask = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      apiRequest<{ task: Task }>(isEdit ? `/tasks/${task!.id}` : "/tasks", {
        method: isEdit ? "PUT" : "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      onClose();
    },
  });

  function handleSubmit() {
    if (isEdit && !canEditStatus) return;

    const body: Record<string, unknown> = {};
    const dateValue = deadline ? `${deadline}T12:00:00.000Z` : null;

    if (!task) {
      Object.assign(body, { title: title.trim(), description, status, teamId,
        assigneeId: assigneeId || null, deadline: dateValue });
    } else {
      if (status !== task.status) body.status = status;
      if (canManage) {
        if (title.trim() !== task.title) body.title = title.trim();
        if (description !== (task.description ?? "")) body.description = description;
        if (assigneeId !== (task.assigneeId ?? "")) body.assigneeId = assigneeId || null;
        if (deadline !== (task.deadline?.slice(0, 10) ?? "")) body.deadline = dateValue;
      }
    }

    if (task && Object.keys(body).length === 0) return onClose();
    saveTask.mutate(body);
  }

  const fieldErrors = saveTask.isError ? getApiFieldErrors(saveTask.error) : {};
  const formError = saveTask.isError
    ? getApiFormError(saveTask.error, "Failed to save task")
    : undefined;
  const inputClass =
    "w-full rounded-md border bg-white px-3 py-2 text-sm outline-none focus:border-brand-700 disabled:bg-ink-50 disabled:text-ink-500";
  const fieldClass = (field: string) =>
    `${inputClass} ${
      fieldErrors[field]
        ? "border-red-500 focus:border-red-500"
        : "border-ink-300"
    }`;

  function clearRequestError() {
    if (saveTask.isError) {
      saveTask.reset();
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEdit ? "Edit task" : "Create task"}
        className="w-full max-w-xl overflow-hidden rounded-xl bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-ink-200 p-5">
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
            handleSubmit();
          }}
        >
          <div>
            <label htmlFor="task-title" className="mb-1 block text-sm font-medium">Title</label>
            <input
              id="task-title"
              required
              disabled={isEdit && !canManage}
              className={fieldClass("title")}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                clearRequestError();
              }}
              placeholder="Task title"
              aria-invalid={!!fieldErrors.title}
              aria-describedby={
                fieldErrors.title ? "task-title-error" : undefined
              }
            />
            {fieldErrors.title && (
              <p
                id="task-title-error"
                role="alert"
                className="mt-1 text-sm text-red-600"
              >
                {fieldErrors.title}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="task-description" className="mb-1 block text-sm font-medium">
              Description
            </label>
            <textarea
              id="task-description"
              rows={3}
              disabled={isEdit && !canManage}
              className={fieldClass("description")}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                clearRequestError();
              }}
              placeholder="Task description"
              aria-invalid={!!fieldErrors.description}
              aria-describedby={
                fieldErrors.description ? "task-description-error" : undefined
              }
            />
            {fieldErrors.description && (
              <p
                id="task-description-error"
                role="alert"
                className="mt-1 text-sm text-red-600"
              >
                {fieldErrors.description}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="task-team" className="mb-1 block text-sm font-medium">Team</label>
              <select
                id="task-team"
                required
                disabled={isEdit}
                className={fieldClass("teamId")}
                value={teamId}
                onChange={(e) => {
                  setTeamId(e.target.value);
                  setAssigneeId("");
                  clearRequestError();
                }}
                aria-invalid={!!fieldErrors.teamId}
                aria-describedby={
                  fieldErrors.teamId ? "task-team-error" : undefined
                }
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
              {fieldErrors.teamId && (
                <p
                  id="task-team-error"
                  role="alert"
                  className="mt-1 text-sm text-red-600"
                >
                  {fieldErrors.teamId}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="task-status" className="mb-1 block text-sm font-medium">Status</label>
              <select
                id="task-status"
                disabled={isEdit && !canEditStatus}
                className={fieldClass("status")}
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value as TaskStatus);
                  clearRequestError();
                }}
                aria-invalid={!!fieldErrors.status}
                aria-describedby={
                  fieldErrors.status ? "task-status-error" : undefined
                }
              >
                <option value="TODO">To do</option>
                <option value="IN_PROGRESS">In progress</option>
                <option value="DONE">Done</option>
              </select>
              {fieldErrors.status && (
                <p
                  id="task-status-error"
                  role="alert"
                  className="mt-1 text-sm text-red-600"
                >
                  {fieldErrors.status}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="task-assignee" className="mb-1 block text-sm font-medium">Assignee</label>
              <select
                id="task-assignee"
                disabled={isEdit && !canManage}
                className={fieldClass("assigneeId")}
                value={assigneeId}
                onChange={(e) => {
                  setAssigneeId(e.target.value);
                  clearRequestError();
                }}
                aria-invalid={!!fieldErrors.assigneeId}
                aria-describedby={
                  fieldErrors.assigneeId ? "task-assignee-error" : undefined
                }
              >
                <option value="">Unassigned</option>
                {teamAssignees.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.username}
                  </option>
                ))}
              </select>
              {fieldErrors.assigneeId && (
                <p
                  id="task-assignee-error"
                  role="alert"
                  className="mt-1 text-sm text-red-600"
                >
                  {fieldErrors.assigneeId}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="task-deadline" className="mb-1 block text-sm font-medium">Deadline</label>
              <input
                id="task-deadline"
                type="date"
                min={isEdit && deadline === task?.deadline?.slice(0, 10)
                  ? undefined
                  : today}
                disabled={isEdit && !canManage}
                className={fieldClass("deadline")}
                value={deadline}
                onChange={(e) => {
                  setDeadline(e.target.value);
                  clearRequestError();
                }}
                aria-invalid={!!fieldErrors.deadline}
                aria-describedby={
                  fieldErrors.deadline ? "task-deadline-error" : undefined
                }
              />
              {fieldErrors.deadline && (
                <p
                  id="task-deadline-error"
                  role="alert"
                  className="mt-1 text-sm text-red-600"
                >
                  {fieldErrors.deadline}
                </p>
              )}
            </div>
          </div>

          {formError && (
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
              className="rounded-md border border-ink-300 px-4 py-2 text-sm"
            >
              Cancel
            </button>

            {(!isEdit || canEditStatus) && (
              <button
                type="submit"
                disabled={saveTask.isPending || (!isEdit && !teamId)}
                className="rounded-md bg-brand-500 px-4 py-2 text-sm font-semibold text-ink-900 hover:bg-brand-600 disabled:opacity-50"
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
