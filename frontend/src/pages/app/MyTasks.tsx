import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";

import Divider from "../../components/Divider";
import FilterSelect from "../../components/FilterSelect";
import TaskTable from "../../components/tasks/TaskTable";

import { useTasks } from "../../hooks/useTasks";
import type { TaskStatus } from "../../types/task";

type CurrentUser = {
  id: string;
  username: string;
  avatarUrl: string | null;
};

export default function MyTasks() {
  const queryClient = useQueryClient();

  const { data, isPending, isError } = useTasks();

  const { data: user, isPending: userPending } = useQuery<CurrentUser>({
    queryKey: ["auth", "me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me", {
        credentials: "include",
      });

      if (!res.ok) {
        throw new Error("Failed to get current user");
      }

      return res.json();
    },
  });

  const [search, setSearch] = useState("");
  const [team, setTeam] = useState("");
  const [assignee, setAssignee] = useState("");
  const [status, setStatus] = useState("");
  const [deadline, setDeadline] = useState("");
  const [sort, setSort] = useState("deadline");

  const tasks = data?.tasks ?? [];

  const teamOptions = useMemo(() => {
    const teams = new Map<string, string>();

    tasks.forEach((task) => {
      teams.set(task.teamId, task.team?.name ?? task.teamId);
    });

    return [
      { label: "All teams", value: "" },
      ...Array.from(teams, ([value, label]) => ({
        label,
        value,
      })),
    ];
  }, [data]);

  const assigneeOptions = useMemo(() => {
    const users = new Map<string, string>();

    tasks.forEach((task) => {
      if (task.assigneeId) {
        users.set(task.assigneeId, task.assignee?.username ?? task.assigneeId);
      }
    });

    return [
      { label: "All assignees", value: "" },
      { label: "Assigned to me", value: "me" },
      { label: "Unassigned", value: "unassigned" },
      ...Array.from(users, ([value, label]) => ({
        label,
        value,
      })),
    ];
  }, [data]);

  const filteredTasks = useMemo(() => {
    const now = new Date();

    // Monday through Sunday of the current week
    const startOfWeek = new Date(now);
    startOfWeek.setHours(0, 0, 0, 0);
    startOfWeek.setDate(
      startOfWeek.getDate() - ((startOfWeek.getDay() + 6) % 7),
    );

    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(endOfWeek.getDate() + 7);

    const result = tasks.filter((task) => {
      const searchText = [
        task.id,
        task.title,
        task.description ?? "",
        task.assignee?.username ?? "",
      ]
        .join(" ")
        .toLowerCase();

      if (search && !searchText.includes(search.toLowerCase().trim())) {
        return false;
      }

      if (team && task.teamId !== team) {
        return false;
      }

      if (status && task.status !== status) {
        return false;
      }

      if (assignee === "me" && task.assigneeId !== user?.id) {
        return false;
      }

      if (assignee === "unassigned" && task.assigneeId !== null) {
        return false;
      }

      if (
        assignee &&
        assignee !== "me" &&
        assignee !== "unassigned" &&
        task.assigneeId !== assignee
      ) {
        return false;
      }

      if (deadline) {
        if (!task.deadline) return false;

        const taskDate = new Date(task.deadline);

        if (deadline === "overdue") {
          if (taskDate >= now || task.status === "DONE") {
            return false;
          }
        }

        if (deadline === "week") {
          if (taskDate < startOfWeek || taskDate >= endOfWeek) {
            return false;
          }
        }
      }

      return true;
    });

    return result.sort((a, b) => {
      if (sort === "title") {
        return a.title.localeCompare(b.title);
      }

      if (sort === "updatedAt") {
        return (
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );
      }

      // Soonest deadline, with tasks without deadlines last
      if (!a.deadline) return b.deadline ? 1 : 0;
      if (!b.deadline) return -1;

      return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
    });
  }, [tasks, search, team, assignee, status, deadline, sort, user?.id]);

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

      if (!res.ok) {
        throw new Error(`Failed to update task (${res.status})`);
      }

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
  }

  if (isPending || userPending) {
    return <p className="p-5">Loading tasks...</p>;
  }

  if (isError || !user) {
    return <p className="p-5">Failed to load tasks or user.</p>;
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
            placeholder="Search by title, description, person, or ID"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <Search
            className="absolute top-1/2 left-2.5 -translate-y-1/2 text-gray-500"
            size={15}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <FilterSelect value={team} onChange={setTeam} options={teamOptions} />

          <FilterSelect
            value={assignee}
            onChange={setAssignee}
            options={assigneeOptions}
          />

          <FilterSelect
            value={status}
            onChange={setStatus}
            options={[
              { label: "Any status", value: "" },
              { label: "To do", value: "TODO" },
              { label: "In progress", value: "IN_PROGRESS" },
              { label: "Done", value: "DONE" },
            ]}
          />

          <FilterSelect
            value={deadline}
            onChange={setDeadline}
            options={[
              { label: "Any deadline", value: "" },
              { label: "Overdue", value: "overdue" },
              { label: "Due this week", value: "week" },
            ]}
          />

          <FilterSelect
            value={sort}
            onChange={setSort}
            options={[
              { label: "Sort: soonest deadline", value: "deadline" },
              { label: "Sort: recently updated", value: "updatedAt" },
              { label: "Sort: title A-Z", value: "title" },
            ]}
          />
        </div>

        <div className="flex justify-between">
          <div className="text-sm text-gray-600">
            <span>{filteredTasks.length}</span> of <span>{tasks.length}</span>{" "}
            loaded tasks
          </div>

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
          Failed to update task status. Please try again.
        </p>
      )}

      <TaskTable
        tasks={filteredTasks}
        currentUserId={user.id}
        memberships={{}}
        onStatusChange={(taskId, status) =>
          updateTask.mutate({ taskId, status })
        }
      />

      {data && data.pagination.totalPages > 1 && (
        <p className="mt-3 text-center text-xs text-gray-500">
          Showing one page of {data.pagination.total} tasks. Pagination will be
          added next.
        </p>
      )}
    </div>
  );
}
