import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";

import type {
  Task,
  TaskFilters,
  TaskStatus,
  TeamTaskAccess,
} from "../../types/task";
import FilterSelect from "../../components/FilterSelect";
import TaskTable from "../../components/tasks/TaskTable";
import Pagination from "../../components/Pagination";
import Divider from "../../components/Divider";
import { useTasks } from "../../hooks/useTasks";
import TaskModal from "../../components/tasks/TaskModal";
import TaskDetails from "../../components/tasks/TaskDetails";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { apiRequest, getApiErrorMessage } from "../../utils/apiClient";

export default function MyTasks() {
  const queryClient = useQueryClient();

  const {
    data: user,
    isPending: userPending,
    isError: userError,
  } = useCurrentUser();

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [team, setTeam] = useState("");
  const [assignee, setAssignee] = useState("me");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("deadline");
  const [page, setPage] = useState(1);
  const [deadline, setDeadline] = useState("");
  const [deadlineFrom, setDeadlineFrom] = useState("");
  const [deadlineTo, setDeadlineTo] = useState("");

  const [modalTask, setModalTask] = useState<Task | null | undefined>(
    undefined,
  );
  const [detailsTask, setDetailsTask] = useState<Task | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);

    return () => clearTimeout(timer);
  }, [search]);

  const filters: TaskFilters = {
    page,
    limit: 10,
    search: debouncedSearch || undefined,
    teamId: team || undefined,
    assigneeId: assignee === "me" ? user?.id : assignee || undefined,
    status: status ? (status as TaskStatus) : undefined,
    deadlineFrom: deadlineFrom || undefined,
    deadlineTo: deadlineTo || undefined,
    sort: sort as TaskFilters["sort"],
    order: sort === "updatedAt" ? "desc" : "asc",
  };

  const { data, isPending, isError, error } = useTasks(filters);

  const tasks = data?.tasks ?? [];

  const memberships: Record<string, TeamTaskAccess> = Object.fromEntries(
    (data?.filters.teams ?? []).flatMap((team) => {
      const access = team.isTeamAdmin ? "ADMIN" : team.role;
      return access ? [[team.id, access]] : [];
    }),
  );

  const canCreate = (data?.filters.teams ?? []).some(
    (team) => team.isTeamAdmin || team.role === "MANAGER",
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
    setTeam("");
    setAssignee("me");
    setStatus("");
    setDeadline("");
    setDeadlineFrom("");
    setDeadlineTo("");
    setSort("deadline");
    setPage(1);
  }

  if (userPending) {
    return <p className="p-5">Loading user...</p>;
  }

  if (userError || !user) {
    return <p className="p-5">Failed to load user.</p>;
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <p className="font-mono text-xs tracking-widest text-ink-500">
        ACROSS YOUR TEAMS
      </p>

      <h1 className="mt-2 text-2xl font-bold text-ink-900">My tasks</h1>

      <div className="flex items-center justify-between">
        <p className="mt-2 text-xs text-ink-600">
          Everything assigned to you, from every team you belong to.
        </p>

        {canCreate && (
          <button
            onClick={() => setModalTask(null)}
            className="flex items-center gap-2 rounded-md bg-brand-500 px-3 py-2 text-sm font-bold text-ink-900"
          >
            <Plus size={15} />
            Create task
          </button>
        )}
      </div>

      <Divider className="my-4" />

      <div className="mb-5 flex flex-col gap-4 rounded-md border border-ink-200 bg-white p-3">
        <div className="relative">
          <input
            className="w-full rounded-md border border-ink-300 p-2 pl-8 text-sm outline-none transition-colors focus:border-brand-700 focus:ring-2 focus:ring-brand-500/20"
            placeholder="Search by title or description"
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />

          <Search
            className="absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-500"
            size={15}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <FilterSelect
            label="Filter by team"
            value={team}
            onChange={(value) => {
              setTeam(value);
              setAssignee("me");
              setPage(1);
            }}
            options={[
              { label: "All teams", value: "" },
              ...(data?.filters.teams ?? []).map((team) => ({
                label: team.name,
                value: team.id,
              })),
            ]}
          />

          <FilterSelect
            label="Filter by assignee"
            value={assignee}
            onChange={(value) => {
              setAssignee(value);
              setPage(1);
            }}
            options={[
              { label: "All assignees", value: "" },
              { label: "Assigned to me", value: "me" },
              ...(data?.filters.assignees ?? []).map((member) => ({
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
            className="cursor-pointer text-sm font-semibold text-brand-700 hover:underline"
            onClick={clearFilters}
          >
            Clear filters
          </button>
        </div>
      </div>

      {updateTask.isError && (
        <p role="alert" className="mb-3 text-sm text-red-600">
          {getApiErrorMessage(
            updateTask.error,
            "Failed to update task status.",
          )}
        </p>
      )}

      <div className="overflow-hidden rounded-lg border border-ink-200 bg-white">
        {isPending ? (
          <p className="p-5">Loading tasks...</p>
        ) : isError ? (
          <p role="alert" className="p-5 text-red-600">
            {getApiErrorMessage(error, "Failed to load tasks.")}
          </p>
        ) : (
          <>
            <TaskTable
              tasks={tasks}
              currentUserId={user.id}
              memberships={memberships}
              onStatusChange={(taskId, status) =>
                updateTask.mutate({ taskId, status })
              }
              onTaskClick={setDetailsTask}
            />

            <Pagination
              page={data?.pagination.page ?? 1}
              totalPages={data?.pagination.totalPages ?? 0}
              total={data?.pagination.total ?? 0}
              onPageChange={setPage}
            />
          </>
        )}
      </div>

      {modalTask !== undefined && (
        <TaskModal
          key={modalTask?.id ?? "create"}
          task={modalTask}
          teams={data?.filters.teams ?? []}
          assignees={data?.filters.assignees ?? []}
          currentUserId={user.id}
          onClose={() => setModalTask(undefined)}
        />
      )}

      {detailsTask && (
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
    </div>
  );
}
