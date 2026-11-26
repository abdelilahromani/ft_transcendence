import { Plus } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import TeamFormModal from "../../components/teams/TeamFormModal";
import type { TeamFormValues } from "../../components/teams/TeamFormModal";
import { useCreateTeam, useTeamDirectory } from "../../hooks/useTeams";
import type {
  TeamDirectoryItem,
  TeamDirectoryMember,
} from "../../types/team";
import {
  getAvatarColor,
  getTeamColor,
  getTeamInitials,
  getTeamRoleStyle,
} from "../../utils/teamDisplay";

export default function Teams() {
  const {
    data: teams = [],
    isPending,
    isError,
    error,
    refetch,
  } = useTeamDirectory();
  const createTeam = useCreateTeam();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isCreateOpen = searchParams.get("create") === "true";

  function openCreateModal() {
    createTeam.reset();
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set("create", "true");
      return next;
    });
  }

  function closeCreateModal() {
    createTeam.reset();
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("create");
      return next;
    }, { replace: true });
  }

  async function handleCreateTeam(values: TeamFormValues) {
    const team = await createTeam.mutateAsync({
      name: values.name,
      description: values.description || undefined,
    });

    closeCreateModal();
    navigate(`/app/teams/${team.id}`);
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-10 sm:px-8">
      <header className="flex flex-col gap-5 border-b border-gray-200 pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#c54c25]">
            Team directory
          </p>
          <h1 className="mt-2 text-4xl font-bold tracking-tight text-[#19192f]">
            Teams
          </h1>

          <p className="mt-3 max-w-2xl text-base leading-7 text-[#55556e]">
            Browse every TeamRoom workspace. Open the teams you belong to.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#ff6836] px-4 py-2.5 text-sm font-bold text-[#19192f] hover:bg-[#f45a27]"
        >
          <Plus size={18} />
          Create team
        </button>
      </header>

      <section aria-label="All teams" className="mt-8">
        {isPending && <TeamsLoading />}

        {isError && (
          <div className="border-y border-gray-200 py-14 text-center">
            <h2 className="text-lg font-bold text-[#19192f]">
              Could not load teams
            </h2>
            <p className="mt-2 text-sm text-[#55556e]">
              {error instanceof Error
                ? error.message
                : "Check your connection and try again."}
            </p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="mt-5 cursor-pointer rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-bold text-[#19192f] hover:bg-gray-50"
            >
              Try again
            </button>
          </div>
        )}

        {!isPending && !isError && teams.length === 0 && (
          <div className="border-y border-gray-200 py-14 text-center">
            <h2 className="text-lg font-bold text-[#19192f]">No teams yet</h2>
            <p className="mt-2 text-sm text-[#55556e]">
              Create a team to start working with other people.
            </p>
          </div>
        )}

        {!isPending && !isError && teams.length > 0 && (
          <div className="divide-y divide-gray-200 border-y border-gray-200">
            {teams.map((team, index) => (
              <TeamDirectoryRow key={team.id} team={team} index={index} />
            ))}
          </div>
        )}
      </section>

      {isCreateOpen && (
        <TeamFormModal
          title="Create a team"
          submitLabel="Create team"
          pendingLabel="Creating..."
          isSubmitting={createTeam.isPending}
          error={createTeam.error instanceof Error ? createTeam.error.message : undefined}
          onClose={closeCreateModal}
          onSubmit={handleCreateTeam}
        />
      )}
    </div>
  );
}

function TeamsLoading() {
  return (
    <div className="divide-y divide-gray-200 border-y border-gray-200">
      {[1, 2, 3].map((item) => (
        <div
          key={item}
          className="grid animate-pulse gap-4 px-2 py-5 sm:grid-cols-[2rem_1fr] lg:grid-cols-[2rem_minmax(0,1fr)_auto] lg:items-center"
        >
          <div className="h-4 w-5 rounded bg-gray-200" />
          <div className="flex items-center gap-4">
            <div className="size-12 rounded-xl bg-gray-200" />
            <div className="space-y-2">
              <div className="h-5 w-36 rounded bg-gray-200" />
              <div className="h-4 w-60 rounded bg-gray-200" />
            </div>
          </div>
          <div className="col-start-2 flex items-center gap-4 lg:col-start-auto">
            <div className="h-8 w-24 rounded-full bg-gray-200" />
            <div className="h-4 w-28 rounded bg-gray-200" />
            <div className="h-6 w-20 rounded bg-gray-200" />
          </div>
        </div>
      ))}
    </div>
  );
}

function TeamDirectoryRow({
  team,
  index,
}: {
  team: TeamDirectoryItem;
  index: number;
}) {
  const identity = (
    <div className="flex min-w-0 items-center gap-4">
      <span
        className="flex size-12 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white"
        style={{ backgroundColor: getTeamColor(team.id) }}
      >
        {getTeamInitials(team.name)}
      </span>

      <div className="min-w-0">
        <h2
          className={`truncate text-lg font-bold tracking-tight text-[#19192f] ${
            team.role ? "transition-colors group-hover:text-[#c53c08]" : ""
          }`}
        >
          {team.name}
        </h2>
        <p className="mt-0.5 truncate text-sm text-[#55556e]">
          {team.description || "No description yet."}
        </p>
      </div>
    </div>
  );

  return (
    <article className="grid gap-4 px-2 py-5 sm:grid-cols-[2rem_minmax(0,1fr)] lg:grid-cols-[2rem_minmax(0,1fr)_auto] lg:items-center">
      <span className="font-mono text-xs text-[#74748b]">
        {String(index + 1).padStart(2, "0")}
      </span>

      {team.role ? (
        <Link to={`/app/teams/${team.id}`} className="group min-w-0">
          {identity}
        </Link>
      ) : (
        identity
      )}

      <div className="col-start-2 flex flex-wrap items-center gap-x-4 gap-y-3 lg:col-start-auto lg:flex-nowrap lg:justify-end">
        <MemberAvatarStack members={team.memberPreview} />

        <p className="whitespace-nowrap font-mono text-xs text-[#55556e]">
          {team.memberCount} {team.memberCount === 1 ? "person" : "people"}
          <span aria-hidden="true"> · </span>
          {team.openTaskCount} open
        </p>

        {team.role ? (
          <span
            className={`rounded-md border px-2 py-0.5 font-mono text-[10px] ${getTeamRoleStyle(team.role)}`}
          >
            {team.role}
          </span>
        ) : (
          <span className="whitespace-nowrap text-xs text-[#74748b]">
            Not a member
          </span>
        )}
      </div>
    </article>
  );
}

function MemberAvatarStack({ members }: { members: TeamDirectoryMember[] }) {
  if (members.length === 0) {
    return null;
  }

  return (
    <div
      className="flex -space-x-1.5"
      aria-label={`Members: ${members.map((member) => member.username).join(", ")}`}
    >
      {members.map((member) => (
        <span
          key={member.userId}
          title={member.username}
          className="relative flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#f7f8fa] text-[10px] font-bold text-white"
          style={{
            backgroundColor: getAvatarColor(
              `${member.username}:${member.userId}`,
            ),
          }}
        >
          {member.avatarUrl ? (
            <img
              src={member.avatarUrl}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            getTeamInitials(member.username)
          )}
        </span>
      ))}
    </div>
  );
}
