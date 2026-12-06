import { useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  Task,
  TaskFilters,
  TaskStatus,
  TeamTaskAccess,
} from "../../../types/task";
import TaskDetails from "../../../components/tasks/TaskDetails";
import FilterSelect from "../../../components/FilterSelect";
import TaskTable from "../../../components/tasks/TaskTable";
import TaskModal from "../../../components/tasks/TaskModal";
import Pagination from "../../../components/Pagination";
import { useTasks } from "../../../hooks/useTasks";
import Divider from "../../../components/Divider";
import { useParams } from "react-router-dom";
import { Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { useCurrentUser } from "../../../hooks/useCurrentUser";
import {
  apiRequest,
  getApiErrorMessage,
  getApiFieldError,
  getApiFormError,
} from "../../../utils/apiClient";

export default function TeamTasks() {
  const { teamId } = useParams<{ teamId: string }>();
  const queryClient = useQueryClient();

  const { data: user, error: userError } = useCurrentUser();

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [assignee, setAssignee] = useState("");
  const [status, setStatus] = useState("");
  const [deadline, setDeadline] = useState("");
  const [deadlineFrom, setDeadlineFrom] = useState("");
  const [deadlineTo, setDeadlineTo] = useState("");
  const [sort, setSort] = useState("deadline");
  const [page, setPage] = useState(1);
  const [modalTask, setModalTask] = useState<Task | null | undefined>();
  const [detailsTask, setDetailsTask] = useState<Task | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const filters: TaskFilters = {
    teamId,
    page,
    limit: 10,
    search: debouncedSearch || undefined,
    assigneeId: assignee === "me" ? user?.id : assignee || undefined,
    status: status ? (status as TaskStatus) : undefined,
    deadlineFrom: deadlineFrom || undefined,
    deadlineTo: deadlineTo || undefined,
    sort: sort as TaskFilters["sort"],
    order: sort === "updatedAt" ? "desc" : "asc",
  };

  const {
    data,
    isPending,
    isError,
    isFetching,
    error: tasksError,
  } = useTasks(filters);

  const tasks = data?.tasks ?? [];
  const currentTeam = data?.filters.teams.find((team) => team.id === teamId);

  const memberships: Record<string, TeamTaskAccess> = Object.fromEntries(
    (data?.filters.teams ?? []).flatMap((team) => {
      const access = team.isTeamAdmin ? "ADMIN" : team.role;
      return access ? [[team.id, access]] : [];
    }),
  );

  const canManage =
    currentTeam?.isTeamAdmin || currentTeam?.role === "MANAGER";

  const teamAssignees = (data?.filters.assignees ?? []).filter((user) =>
    user.memberships.some((member) => member.teamId === teamId),
  );

  const updateTask = useMutation({
    mutationFn: async ({
      taskId,
      status,
    }: {
      taskId: string;
      status: TaskStatus;
    }) => {
      return apiRequest<{ task: Task }>(`/tasks/${taskId}`, {
        method: "PUT",
        body: JSON.stringify({ status }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
    },
  });

  function changeDeadline(value: string) {
    setDeadline(value);
    setPage(1);

    if (!value) {
      setDeadlineFrom("");
      setDeadlineTo("");
      return;
    }

    const now = new Date();

    if (value === "overdue") {
      setDeadlineFrom("");
      setDeadlineTo(now.toISOString());
    } else if (value === "week") {
      const end = new Date(now);
      end.setDate(end.getDate() + 7);

      setDeadlineFrom(now.toISOString());
      setDeadlineTo(end.toISOString());
    }
  }

  function clearFilters() {
    setSearch("");
    setDebouncedSearch("");
    setAssignee("");
    setStatus("");
    setDeadline("");
    setDeadlineFrom("");
    setDeadlineTo("");
    setSort("deadline");
    setPage(1);
  }

  if (!teamId) {
    return <p className="p-5">Team not found.</p>;
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <p className="font-mono text-xs tracking-widest text-ink-500">
        {currentTeam?.name ?? "TEAM"} / TASKS
      </p>

      <div className="mt-2 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink-900">Tasks</h1>
          <p className="mt-2 text-xs text-ink-600">
            Manage tasks for {currentTeam?.name ?? "this team"}.
          </p>
        </div>

        {canManage && (
          <button
            onClick={() => setModalTask(null)}
            className="flex items-center gap-2 rounded-md bg-brand-500 px-3 py-2 text-sm font-bold text-ink-900 hover:bg-brand-600"
          >
            <Plus size={15} />
            Create task
          </button>
        )}
      </div>

      <Divider className="my-4" />

      {userError && (
        <p role="alert" className="mb-3 text-sm text-red-600">
          {getApiErrorMessage(userError, "Failed to load your account.")}
        </p>
      )}

      <div className="mb-5 flex flex-col gap-4 rounded-md border border-ink-200 bg-white p-3">
        <div className="relative">
          <input
            type="search"
            value={search}
            placeholder="Search by title or description"
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-md border border-ink-300 p-2 pl-8 text-sm outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-500/20"
          />

          <Search
            size={15}
            className="absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-500"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FilterSelect
            label="Filter by assignee"
            value={assignee}
            onChange={(value) => {
              setAssignee(value);
              setPage(1);
            }}
            options={[
              { label: "Anyone", value: "" },
              { label: "Assigned to me", value: "me" },
              ...teamAssignees.map((member) => ({
                label: member.username,
                value: member.id,
              })),
            ]}
          />

          <FilterSelect
            label="Filter by status"
            value={status}
            onChange={(value) => {
              setStatus(value);
              setPage(1);
            }}
            options={[
              { label: "Any status", value: "" },
              { label: "To do", value: "TODO" },
              { label: "In progress", value: "IN_PROGRESS" },
              { label: "Done", value: "DONE" },
            ]}
          />

          <FilterSelect
            label="Filter by deadline"
            value={deadline}
            onChange={changeDeadline}
            options={[
              { label: "Any deadline", value: "" },
              { label: "Past deadline", value: "overdue" },
              { label: "Due within 7 days", value: "week" },
            ]}
          />

          <FilterSelect
            label="Sort tasks"
            value={sort}
            onChange={(value) => {
              setSort(value);
              setPage(1);
            }}
            options={[
              { label: "Soonest deadline", value: "deadline" },
              { label: "Recently updated", value: "updatedAt" },
              { label: "Title A-Z", value: "title" },
            ]}
          />
        </div>

        <div className="flex items-center justify-between">
          <span className="text-sm text-ink-600">
            {tasks.length} of {data?.pagination.total ?? 0} tasks
          </span>

          <button
            onClick={clearFilters}
            className="cursor-pointer text-sm font-semibold text-brand-700 hover:underline"
          >
            Clear filters
          </button>
        </div>
      </div>

      {updateTask.isError && (
        <p role="alert" className="mb-3 text-sm text-red-600">
          {getApiFieldError(updateTask.error, "status") ||
            getApiFormError(updateTask.error, "Failed to update task status.")}
        </p>
      )}

      <div className="overflow-hidden rounded-lg border border-ink-200 bg-white">
        {isPending ? (
          <p className="p-5 text-sm text-ink-500">Loading tasks...</p>
        ) : isError ? (
          <p role="alert" className="p-5 text-sm text-red-600">
            {getApiErrorMessage(tasksError, "Failed to load tasks.")}
          </p>
        ) : (
          <div
            className={`transition-opacity duration-200 ${
              isFetching ? "opacity-60" : "opacity-100"
            }`}
          >
            <TaskTable
              tasks={tasks}
              currentUserId={user?.id ?? ""}
              memberships={memberships}
              onTaskClick={setDetailsTask}
              onStatusChange={(taskId, status) =>
                updateTask.mutate({ taskId, status })
              }
            />

            <Pagination
              page={data?.pagination.page ?? 1}
              totalPages={data?.pagination.totalPages ?? 0}
              total={data?.pagination.total ?? 0}
              onPageChange={setPage}
            />
          </div>
        )}
      </div>

      {detailsTask && user && (
        <TaskDetails
          task={detailsTask}
          canManage={
            memberships[detailsTask.teamId] === "ADMIN" ||
            memberships[detailsTask.teamId] === "MANAGER"
          }
          currentUserId={user.id}
          onClose={() => setDetailsTask(null)}
          onEdit={() => {
            setModalTask(detailsTask);
            setDetailsTask(null);
          }}
        />
      )}

      {modalTask !== undefined && user && (
        <TaskModal
          key={modalTask?.id ?? "create"}
          task={modalTask}
          teams={currentTeam ? [currentTeam] : []}
          assignees={teamAssignees}
          currentUserId={user.id}
          onClose={() => setModalTask(undefined)}
        />
      )}
    </div>
  );
}
