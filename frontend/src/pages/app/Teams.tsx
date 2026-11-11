import { Plus, UsersRound } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import TeamFormModal from "../../components/teams/TeamFormModal";
import type { TeamFormValues } from "../../components/teams/TeamFormModal";
import { useCreateTeam, useTeams } from "../../hooks/useTeams";
import {
  getTeamColor,
  getTeamInitials,
  getTeamRoleStyle,
} from "../../utils/teamDisplay";

export default function Teams() {
  const { data: teams = [], isPending, isError, error, refetch } = useTeams();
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
    <div className="mx-auto max-w-7xl px-8 py-10">
      <header className="flex flex-col gap-6 border-b border-gray-200 pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs tracking-[0.2em] text-[#55556e]">
            MY WORKSPACE
          </p>

          <h1 className="mt-3 text-4xl font-bold tracking-tight text-[#19192f]">
            Teams
          </h1>

          <p className="mt-3 text-lg text-[#55556e]">
            Each team has its own work and members. Open the one you want to
            manage.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#ff6836] px-5 py-3 text-sm font-bold text-[#19192f] hover:bg-[#f45a27]"
        >
          <Plus size={18} />
          Create team
        </button>
      </header>

      <section aria-label="Your teams" className="mt-6">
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
              <Link
                key={team.id}
                to={`/app/teams/${team.id}`}
                className="group grid gap-5 px-2 py-7 transition-colors hover:bg-white sm:grid-cols-[3rem_1fr_auto] sm:items-center"
              >
                <span className="font-mono text-sm text-[#74748b]">
                  {String(index + 1).padStart(2, "0")}
                </span>

                <div className="flex min-w-0 items-center gap-5">
                  <span
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-base font-bold text-white"
                    style={{ backgroundColor: getTeamColor(team.id) }}
                  >
                    {getTeamInitials(team.name)}
                  </span>

                  <div className="min-w-0">
                    <h2 className="truncate text-xl font-bold text-[#19192f] group-hover:text-[#c53c08]">
                      {team.name}
                    </h2>
                    <p className="mt-1 truncate text-sm text-[#55556e]">
                      {team.description || "No description yet."}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-5 pl-[5.75rem] sm:pl-0">
                  <span className="flex items-center gap-2 text-sm text-[#55556e]">
                    <UsersRound size={16} strokeWidth={1.8} />
                    {team.memberCount}{" "}
                    {team.memberCount === 1 ? "person" : "people"}
                  </span>

                  <span
                    className={`rounded-md border px-2.5 py-1 font-mono text-[11px] ${getTeamRoleStyle(team.role)}`}
                  >
                    {team.role}
                  </span>
                </div>
              </Link>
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
          className="grid animate-pulse grid-cols-[3rem_1fr_auto] items-center gap-5 px-2 py-7"
        >
          <div className="h-4 w-5 rounded bg-gray-200" />
          <div className="flex items-center gap-5">
            <div className="h-14 w-14 rounded-xl bg-gray-200" />
            <div className="space-y-2">
              <div className="h-5 w-36 rounded bg-gray-200" />
              <div className="h-4 w-60 rounded bg-gray-200" />
            </div>
          </div>
          <div className="h-7 w-24 rounded bg-gray-200" />
        </div>
      ))}
    </div>
  );
}
