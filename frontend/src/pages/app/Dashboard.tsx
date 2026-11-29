import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import TaskStatus from "../../components/tasks/TaskStatus";
import TaskModal from "../../components/tasks/TaskModal";
import type { Task } from "../../types/task";
import { getCurrentUser } from "../../utils/authApi";
import { getTasks } from "../../utils/taskApi";

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function formatDeadline(deadline: string | null) {
  if (!deadline) return "No due date";
  return `Due ${new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
  }).format(new Date(deadline))}`;
}

function TaskRow({ task }: { task: Task }) {
  return (
    <li className="flex flex-col gap-2 border-t border-slate-200 px-4 py-3 first:border-t-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="truncate font-semibold text-slate-950">{task.title}</p>
        <p className="text-xs text-slate-500">{task.team.name}</p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <TaskStatus status={task.status} />
        <span className="text-xs text-slate-500">
          {formatDeadline(task.deadline)}
        </span>
      </div>
    </li>
  );
}

export default function Dashboard() {
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const userQuery = useQuery({
    queryKey: ["auth", "me"],
    queryFn: getCurrentUser,
  });
  const userId = userQuery.data?.id;

  const todoQuery = useQuery({
    queryKey: ["tasks", "dashboard", userId, "TODO"],
    enabled: Boolean(userId),
    queryFn: () =>
      getTasks({
        assigneeId: userId!,
        status: "TODO",
        page: 1,
        limit: 5,
        sort: "deadline",
        order: "asc",
      }),
  });

  const progressQuery = useQuery({
    queryKey: ["tasks", "dashboard", userId, "IN_PROGRESS"],
    enabled: Boolean(userId),
    queryFn: () =>
      getTasks({
        assigneeId: userId!,
        status: "IN_PROGRESS",
        page: 1,
        limit: 5,
        sort: "deadline",
        order: "asc",
      }),
  });

  if (userQuery.isError || todoQuery.isError || progressQuery.isError) {
    return (
      <p role="alert" className="p-8 text-red-700">
        Could not load your dashboard. Please try again.
      </p>
    );
  }

  if (userQuery.isPending || todoQuery.isPending || progressQuery.isPending) {
    return <p className="p-8 text-slate-600">Loading dashboard...</p>;
  }

  const todoTasks = todoQuery.data.tasks;
  const progressTasks = progressQuery.data.tasks;
  const openCount =
    todoQuery.data.pagination.total + progressQuery.data.pagination.total;
  const featuredTask = progressTasks[0] ?? todoTasks[0];
  const canCreate = todoQuery.data.filters.teams.some(
    (team) => team.role === "OWNER" || team.role === "MANAGER",
  );
  const today = new Intl.DateTimeFormat("en", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">
            {today}
          </p>
          <h1 className="mt-2 text-3xl font-bold text-slate-950">
            Today, together
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {getGreeting()}, {userQuery.data.username}. You have{" "}
            <strong>
              {openCount} open {openCount === 1 ? "task" : "tasks"}
            </strong>{" "}
            assigned to you.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => setCreateTaskOpen(true)}
            className="inline-flex w-fit items-center gap-2 rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600"
          >
            <Plus size={16} aria-hidden="true" />
            Create task
          </button>
        )}
      </header>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <p className="text-xs font-semibold uppercase tracking-widest text-orange-600">
          Your next task
        </p>
        {featuredTask ? (
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-xl font-bold text-slate-950">
                {featuredTask.title}
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                {featuredTask.team.name} · {formatDeadline(featuredTask.deadline)}
              </p>
              <div className="mt-3 w-fit">
                <TaskStatus status={featuredTask.status} />
              </div>
            </div>
            <Link
              to="/app/tasks"
              className="inline-flex items-center gap-1 text-sm font-semibold text-orange-700 hover:underline"
            >
              View tasks <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <p className="mt-3 text-sm text-slate-600">
            No open tasks assigned to you right now.
          </p>
        )}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <h2 className="font-semibold text-slate-950">Assigned to you</h2>
            <Link to="/app/tasks" className="text-sm font-semibold text-orange-700 hover:underline">
              All my tasks
            </Link>
          </div>
          {todoTasks.length > 0 ? (
            <ul>{todoTasks.map((task) => <TaskRow key={task.id} task={task} />)}</ul>
          ) : (
            <p className="p-4 text-sm text-slate-600">No tasks to start.</p>
          )}
        </section>

        <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-4 py-3">
            <h2 className="font-semibold text-slate-950">Work moving forward</h2>
          </div>
          {progressTasks.length > 0 ? (
            <ul>{progressTasks.map((task) => <TaskRow key={task.id} task={task} />)}</ul>
          ) : (
            <p className="p-4 text-sm text-slate-600">No tasks in progress.</p>
          )}
        </section>
      </div>

      {createTaskOpen && (
        <TaskModal
          task={null}
          teams={todoQuery.data.filters.teams}
          assignees={todoQuery.data.filters.assignees}
          currentUserId={userQuery.data.id}
          onClose={() => setCreateTaskOpen(false)}
        />
      )}
    </div>
  );
}
