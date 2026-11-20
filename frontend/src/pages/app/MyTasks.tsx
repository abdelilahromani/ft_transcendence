import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { TaskFilters, TaskStatus } from "../../types/task";
import FilterSelect from "../../components/FilterSelect";
import TaskTable from "../../components/tasks/TaskTable";
import Pagination from "../../components/Pagination";
import { useTasks } from "../../hooks/useTasks";
import { useTeams } from "../../hooks/useTeams";
import Divider from "../../components/Divider";
import { Plus, Search } from "lucide-react";
import { useState } from "react";

type CurrentUser = {
  id: string;
  username: string;
  avatarUrl: string | null;
};

export default function MyTasks() {
  const queryClient = useQueryClient();

  const { data: user, isPending: userPending } = useQuery<CurrentUser>({
    queryKey: ["auth", "me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me", {
        credentials: "include",
      });

      if (!res.ok) throw new Error("Failed to get user");
      return res.json();
    },
  });

  const { data: teamsData } = useTeams();

  const [search, setSearch] = useState("");
  const [team, setTeam] = useState("");
  const [assignee, setAssignee] = useState("");
  const [status, setStatus] = useState("");
  const [deadline, setDeadline] = useState("");
  const [sort, setSort] = useState("deadline");
  const [page, setPage] = useState(1);

  const filters: TaskFilters = {
    page,
    limit: 10,
    search: search || undefined,
    teamId: team || undefined,
    assigneeId: assignee === "me" ? user?.id : assignee || undefined,
    status: status ? (status as TaskStatus) : undefined,
    sort: sort as TaskFilters["sort"],
    order: sort === "updatedAt" ? "desc" : "asc",
  };

  if (deadline === "overdue") {
    filters.deadlineTo = new Date().toISOString();
  }

  if (deadline === "week") {
    const now = new Date();
    const end = new Date();

    end.setDate(now.getDate() + 7);

    filters.deadlineFrom = now.toISOString();
    filters.deadlineTo = end.toISOString();
  }

  const { data, isPending, isError } = useTasks(filters);

  const tasks = data?.tasks ?? [];

  const assignees = tasks.filter(
    (task, index) =>
      task.assigneeId &&
      tasks.findIndex((t) => t.assigneeId === task.assigneeId) === index,
  );

  const updateTask = useMutation({
    mutationFn: async ({
      taskId,
      status,
    }: {
      taskId: string;
      status: TaskStatus;
    }) => {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: "PUT",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status }),
      });

      if (!res.ok) throw new Error("Failed to update task");

      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
    },
  });

  function clearFilters() {
    setSearch("");
    setTeam("");
    setAssignee("");
    setStatus("");
    setDeadline("");
    setSort("deadline");
    setPage(1);
  }

  if (isPending || userPending) {
    return <p className="p-5">Loading tasks...</p>;
  }

  if (isError || !user) {
    return <p className="p-5">Failed to load tasks.</p>;
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <p className="font-mono text-xs tracking-widest text-gray-500">
        ACROSS YOUR TEAMS
      </p>

      <h1 className="mt-2 text-2xl font-bold text-[#19192f]">My tasks</h1>

      <div className="flex items-center justify-between">
        <p className="mt-2 text-xs text-gray-600">
          Everything assigned to you, from every team you belong to.
        </p>

        <button className="flex items-center justify-center gap-2 rounded-md bg-orange-500 px-3 py-2 text-sm font-bold text-gray-900 hover:bg-orange-700">
          <Plus size={15} />
          <span>Create task</span>
        </button>
      </div>

      <Divider className="my-4" />

      <div className="mb-5 flex flex-col gap-4 rounded-md border border-gray-200 bg-white p-3">
        <div className="relative">
          <input
            className="w-full rounded-md border border-gray-300 p-2 pl-8 text-sm outline-none transition-colors focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
            placeholder="Search by title or description"
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />

          <Search
            className="absolute top-1/2 left-2.5 -translate-y-1/2 text-gray-500"
            size={15}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <FilterSelect
            value={team}
            onChange={(value) => {
              setTeam(value);
              setPage(1);
            }}
            options={[
              { label: "All teams", value: "" },
              ...(teamsData ?? []).map((t) => ({
                label: t.name,
                value: t.id,
              })),
            ]}
          />

          <FilterSelect
            value={assignee}
            onChange={(value) => {
              setAssignee(value);
              setPage(1);
            }}
            options={[
              { label: "All assignees", value: "" },
              { label: "Assigned to me", value: "me" },
              ...assignees.map((task) => ({
                label: task.assignee?.username ?? "",
                value: task.assigneeId ?? "",
              })),
            ]}
          />

          <FilterSelect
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
            value={deadline}
            onChange={(value) => {
              setDeadline(value);
              setPage(1);
            }}
            options={[
              { label: "Any deadline", value: "" },
              { label: "Past deadline", value: "overdue" },
              { label: "Due within 7 days", value: "week" },
            ]}
          />

          <FilterSelect
            value={sort}
            onChange={(value) => {
              setSort(value);
              setPage(1);
            }}
            options={[
              { label: "Sort: soonest deadline", value: "deadline" },
              { label: "Sort: recently updated", value: "updatedAt" },
              { label: "Sort: title A-Z", value: "title" },
            ]}
          />
        </div>

        <div className="flex items-center justify-between">
          <span className="text-sm text-gray-600">
            {tasks.length} of {data?.pagination.total ?? 0} tasks
          </span>

          <button
            className="cursor-pointer text-sm font-semibold text-orange-700 hover:underline"
            onClick={clearFilters}
          >
            Clear filters
          </button>
        </div>
      </div>

      {updateTask.isError && (
        <p className="mb-3 text-sm text-red-600">
          Failed to update task status.
        </p>
      )}

      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
        <TaskTable
          tasks={tasks}
          currentUserId={user.id}
          memberships={{}}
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
    </div>
  );
}
