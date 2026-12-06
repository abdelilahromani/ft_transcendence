import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, MessageSquare, Plus, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import TaskStatus from "../../components/tasks/TaskStatus";
import TaskModal from "../../components/tasks/TaskModal";
import { useConversations } from "../../hooks/useConversations";
import { useTeams } from "../../hooks/useTeams";
import type { Conversation } from "../../types/conversation";
import type { Task } from "../../types/task";
import type { Team } from "../../types/team";
import { getCurrentUser } from "../../utils/authApi";
import { getTasks } from "../../utils/taskApi";
import {
  getAvatarColor,
  getTeamColor,
  getTeamInitials,
  getTeamRoleStyle,
} from "../../utils/teamDisplay";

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

function formatMessageTime(createdAt: string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(createdAt));
}

function getConversationName(conversation: Conversation, currentUserId: string) {
  if (conversation.type === "TEAM") {
    return conversation.team?.name ?? conversation.name ?? "Team chat";
  }

  return (
    conversation.members?.find((member) => member.userId !== currentUserId)
      ?.user.username ?? "Direct message"
  );
}

function getConversationPath(conversation: Conversation) {
  return conversation.type === "TEAM" && conversation.teamId
    ? `/app/teams/${conversation.teamId}/chat`
    : `/app/messages/${conversation.id}`;
}

function TaskRow({ task }: { task: Task }) {
  return (
    <li className="flex flex-col gap-2 border-t border-ink-200 px-4 py-3 first:border-t-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="truncate font-semibold text-ink-950">{task.title}</p>
        <p className="text-xs text-ink-500">{task.team.name}</p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <TaskStatus status={task.status} />
        <span className="text-xs text-ink-500">
          {formatDeadline(task.deadline)}
        </span>
      </div>
    </li>
  );
}

function WorkCard({ task }: { task: Task }) {
  return (
    <li className="min-w-0 border-t border-ink-200 p-4 sm:odd:border-r">
      <p className="truncate text-xs text-ink-500">{task.team.name}</p>
      <p className="mt-2 font-semibold text-ink-950">{task.title}</p>
      <p className="mt-3 text-xs text-ink-500">
        {task.assignee?.username ?? "Unassigned"} · {formatDeadline(task.deadline)}
      </p>
    </li>
  );
}

function DashboardTeamRow({ team }: { team: Team }) {
  const role = team.isTeamAdmin ? "ADMIN" : team.role;

  return (
    <li className="border-t border-ink-200 first:border-t-0">
      <Link
        to={`/app/teams/${team.id}`}
        className="group flex min-w-0 items-center gap-3 px-4 py-3 transition-colors hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-700"
      >
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white"
          style={{ backgroundColor: getTeamColor(team.id) }}
          aria-hidden="true"
        >
          {getTeamInitials(team.name)}
        </span>

        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-ink-950 transition-colors group-hover:text-brand-700">
            {team.name}
          </span>
          <span className="mt-1 flex items-center gap-2">
            <DashboardMemberAvatarStack team={team} />
            <span className="whitespace-nowrap text-xs text-ink-500">
              {team.memberCount} {team.memberCount === 1 ? "person" : "people"}
            </span>
          </span>
        </span>

        {role && (
          <span
            className={`shrink-0 rounded-md border px-2 py-0.5 font-mono text-[10px] ${getTeamRoleStyle(role)}`}
          >
            {role}
          </span>
        )}
      </Link>
    </li>
  );
}

function DashboardMemberAvatarStack({ team }: { team: Team }) {
  const visibleMembers = team.memberPreviews.slice(0, 3);
  const overflowCount = Math.max(team.memberCount - visibleMembers.length, 0);

  return (
    <span
      className="flex -space-x-1.5"
      aria-label={`${team.memberCount} ${team.memberCount === 1 ? "person" : "people"} in ${team.name}`}
    >
      {visibleMembers.map((member) => {
        const initial = member.username.trim().charAt(0).toUpperCase() || "?";

        return member.avatarUrl ? (
          <img
            key={member.userId}
            src={member.avatarUrl}
            alt=""
            title={member.username}
            className="size-6 rounded-full border-2 border-white object-cover"
          />
        ) : (
          <span
            key={member.userId}
            title={member.username}
            className="flex size-6 items-center justify-center rounded-full border-2 border-white text-[8px] font-bold text-white"
            style={{ backgroundColor: getAvatarColor(member.userId) }}
            aria-hidden="true"
          >
            {initial}
          </span>
        );
      })}

      {overflowCount > 0 && (
        <span className="flex size-6 items-center justify-center rounded-full border-2 border-white bg-ink-100 text-[8px] font-bold text-ink-600">
          +{overflowCount}
        </span>
      )}
    </span>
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
  const teamProgressQuery = useQuery({
    queryKey: ["tasks", "dashboard", "team-progress"],
    queryFn: () =>
      getTasks({
        status: "IN_PROGRESS",
        page: 1,
        limit: 4,
        sort: "updatedAt",
        order: "desc",
      }),
  });
  const conversationsQuery = useConversations();
  const teamsQuery = useTeams();

  if (userQuery.isError || todoQuery.isError || progressQuery.isError) {
    return (
      <p role="alert" className="p-8 text-red-700">
        Could not load your dashboard. Please try again.
      </p>
    );
  }

  if (userQuery.isPending || todoQuery.isPending || progressQuery.isPending) {
    return <p className="p-8 text-ink-600">Loading dashboard...</p>;
  }

  const todoTasks = todoQuery.data.tasks;
  const progressTasks = progressQuery.data.tasks;
  const assignedTasks = [...progressTasks, ...todoTasks].slice(0, 4);
  const openCount =
    todoQuery.data.pagination.total + progressQuery.data.pagination.total;
  const featuredTask = progressTasks[0] ?? todoTasks[0];
  const canCreate = todoQuery.data.filters.teams.some(
    (team) => team.isTeamAdmin || team.role === "MANAGER",
  );
  const recentConversations = (conversationsQuery.data ?? [])
    .filter((conversation) => conversation.lastMessage)
    .slice(0, 7);
  const dashboardTeams = (teamsQuery.data ?? []).slice(0, 4);
  const featuredTeamChat =
    recentConversations.find(
      (conversation) =>
        conversation.type === "TEAM" &&
        conversation.teamId === featuredTask?.teamId,
    ) ??
    recentConversations.find((conversation) => conversation.type === "TEAM");
  const today = new Intl.DateTimeFormat("en", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-4 border-b border-ink-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-ink-500">
            {today}
          </p>
          <h1 className="mt-2 text-3xl font-bold text-ink-950">
            Today, together
          </h1>
          <p className="mt-1 text-sm text-ink-600">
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
            className="inline-flex w-fit items-center gap-2 rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-semibold text-ink-900 hover:bg-brand-600"
          >
            <Plus size={16} aria-hidden="true" />
            Create task
          </button>
        )}
      </header>

      <section className="mt-6 grid overflow-hidden rounded-lg border border-ink-200 bg-white lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="min-w-0 p-5 sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">
            Next up
          </p>
          {featuredTask ? (
            <>
              <h2 className="mt-3 text-xl font-bold text-ink-950">
                {featuredTask.title}
              </h2>
              <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-ink-600">
                <span>{featuredTask.team.name}</span>
                <TaskStatus status={featuredTask.status} />
                <span>{formatDeadline(featuredTask.deadline)}</span>
              </div>
              <div className="mt-6 grid gap-4 border-t border-ink-200 pt-4 text-sm sm:grid-cols-3">
                <div>
                  <p className="text-xs uppercase tracking-wide text-ink-500">Assigned to</p>
                  <p className="mt-1 font-semibold text-ink-950">
                    {featuredTask.assignee?.username ?? "Unassigned"}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-ink-500">Status</p>
                  <p className="mt-1 font-semibold text-ink-950">
                    {featuredTask.status === "IN_PROGRESS" ? "In progress" : "To do"}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-ink-500">Team</p>
                  <p className="mt-1 font-semibold text-ink-950">{featuredTask.team.name}</p>
                </div>
              </div>
            </>
          ) : (
            <p className="mt-4 text-sm text-ink-600">
              No open tasks assigned to you right now.
            </p>
          )}
        </div>
        <div className="flex min-h-56 min-w-0 flex-col bg-ocean-700 p-5 text-white sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-300">
            {featuredTeamChat
              ? `From ${getConversationName(featuredTeamChat, userQuery.data.id)} chat`
              : "Team chat"}
          </p>
          {featuredTeamChat?.lastMessage ? (
            <>
              <p className="mt-4 line-clamp-3 text-lg font-bold leading-snug">
                “{featuredTeamChat.lastMessage.content}”
              </p>
              <p className="mt-2 text-sm text-blue-100">
                — {featuredTeamChat.lastMessage.sender.username},{" "}
                {formatMessageTime(featuredTeamChat.lastMessage.createdAt)}
              </p>
              <Link
                to={getConversationPath(featuredTeamChat)}
                className="mt-auto inline-flex w-fit items-center gap-2 pt-6 text-sm font-semibold text-brand-200 hover:text-white"
              >
                <MessageSquare size={16} aria-hidden="true" />
                Open team chat <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </>
          ) : (
            <>
              <p className="mt-4 text-lg font-semibold">
                Team conversations will appear here when messages arrive.
              </p>
              <Link to="/app/messages" className="mt-auto pt-6 text-sm font-semibold text-brand-200 hover:text-white">
                Open messages →
              </Link>
            </>
          )}
        </div>
      </section>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <div className="min-w-0 space-y-6">
          {featuredTask && (
            <section className="border-l-4 border-brand-500 py-1 pl-4">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ink-500">
                Focus · {featuredTask.team.name}
              </p>
              <p className="mt-2 font-semibold text-ink-950">
                {featuredTask.description?.trim() || featuredTask.title}
              </p>
            </section>
          )}

          <section className="overflow-hidden rounded-lg border border-ink-200 bg-white">
            <div className="flex items-center justify-between border-b border-ink-200 px-4 py-3">
              <h2 className="font-semibold text-ink-950">Assigned to you</h2>
              <Link to="/app/tasks" className="text-sm font-semibold text-brand-700 hover:underline">
                All my tasks
              </Link>
            </div>
            {assignedTasks.length > 0 ? (
              <ul>{assignedTasks.map((task) => <TaskRow key={task.id} task={task} />)}</ul>
            ) : (
              <p className="p-4 text-sm text-ink-600">No open tasks assigned to you.</p>
            )}
          </section>

          <section className="overflow-hidden rounded-lg border border-ink-200 bg-white">
            <div className="border-b border-ink-200 px-4 py-3">
              <h2 className="font-semibold text-ink-950">Work moving forward</h2>
            </div>
            {teamProgressQuery.isPending ? (
              <p className="p-4 text-sm text-ink-600">Loading team work...</p>
            ) : teamProgressQuery.isError ? (
              <p role="alert" className="p-4 text-sm text-red-700">
                Could not load team work.
              </p>
            ) : teamProgressQuery.data.tasks.length > 0 ? (
              <ul className="grid sm:grid-cols-2">
                {teamProgressQuery.data.tasks.map((task) => (
                  <WorkCard key={task.id} task={task} />
                ))}
              </ul>
            ) : (
              <p className="p-4 text-sm text-ink-600">No team tasks in progress.</p>
            )}
          </section>
        </div>

        <div className="min-w-0 space-y-6">
          <section className="overflow-hidden rounded-lg border border-ink-200 bg-white">
            <div className="flex items-center justify-between border-b border-ink-200 px-4 py-3">
              <h2 className="font-semibold text-ink-950">Recent messages</h2>
              <Link to="/app/messages" className="text-sm font-semibold text-brand-700 hover:underline">
                All messages
              </Link>
            </div>
            {conversationsQuery.isPending ? (
              <p className="p-4 text-sm text-ink-600">Loading messages...</p>
            ) : conversationsQuery.isError ? (
              <p role="alert" className="p-4 text-sm text-red-700">
                Could not load recent messages.
              </p>
            ) : recentConversations.length === 0 ? (
              <p className="p-4 text-sm text-ink-600">No messages yet.</p>
            ) : (
              <ul>
                {recentConversations.map((conversation) => {
                  const message = conversation.lastMessage!;
                  return (
                    <li key={conversation.id} className="border-t border-ink-200 first:border-t-0">
                      <Link
                        to={getConversationPath(conversation)}
                        className="flex min-w-0 gap-3 px-4 py-3 hover:bg-brand-50"
                      >
                        <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-ink-900 text-white">
                          {message.sender.avatarUrl ? (
                            <img
                              src={message.sender.avatarUrl}
                              alt=""
                              className="size-full object-cover"
                            />
                          ) : (
                            <UserRound className="size-5" aria-hidden="true" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-ink-950">
                            {message.senderId === userQuery.data.id ? "You" : message.sender.username}
                            {" in "}
                            {getConversationName(conversation, userQuery.data.id)}
                          </span>
                          <span className="mt-1 block truncate text-sm text-ink-600">
                            {message.content}
                          </span>
                          <time dateTime={message.createdAt} className="mt-1 block text-xs text-ink-500">
                            {formatMessageTime(message.createdAt)}
                          </time>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="overflow-hidden rounded-lg border border-ink-200 bg-white">
            <div className="flex items-center justify-between border-b border-ink-200 px-4 py-3">
              <div>
                <h2 className="font-semibold text-ink-950">Your teams</h2>
                <p className="mt-0.5 text-xs text-ink-500">
                  Workspaces you can access now
                </p>
              </div>
              <Link to="/app/teams" className="text-sm font-semibold text-brand-700 hover:underline">
                All teams
              </Link>
            </div>
            {teamsQuery.isPending ? (
              <div className="space-y-3 p-4" aria-label="Loading teams">
                {[1, 2].map((item) => (
                  <div key={item} className="flex animate-pulse items-center gap-3">
                    <span className="size-10 rounded-xl bg-ink-200" />
                    <span className="h-4 flex-1 rounded bg-ink-200" />
                  </div>
                ))}
              </div>
            ) : teamsQuery.isError ? (
              <div className="flex items-center justify-between gap-4 p-4">
                <p role="alert" className="text-sm text-red-700">
                  Could not load your teams.
                </p>
                <button
                  type="button"
                  onClick={() => void teamsQuery.refetch()}
                  className="shrink-0 text-sm font-semibold text-brand-700 hover:underline"
                >
                  Try again
                </button>
              </div>
            ) : dashboardTeams.length === 0 ? (
              <div className="p-4">
                <p className="text-sm font-medium text-ink-700">No teams yet.</p>
                <p className="mt-1 text-xs text-ink-500">
                  Teams appear here after you create one or accept an invitation.
                </p>
              </div>
            ) : (
              <ul>
                {dashboardTeams.map((team) => (
                  <DashboardTeamRow key={team.id} team={team} />
                ))}
              </ul>
            )}
          </section>
        </div>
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
