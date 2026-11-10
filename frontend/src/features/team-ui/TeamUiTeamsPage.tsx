import { useState } from "react";
import { TeamUiApiError } from "./TeamUiApi";
import {
  useTeamUiCurrentUserQuery,
  useTeamUiTeamsQuery,
} from "./TeamUiQueries";
import TeamUiTeamFormDialog from "./TeamUiTeamFormDialog";
import {
  TeamUiTeamListEmpty,
  TeamUiTeamListError,
  TeamUiTeamListLoading,
} from "./TeamUiTeamListStates";
import TeamUiTeamRow from "./TeamUiTeamRow";

export default function TeamUiTeamsPage() {
  const teamsQuery = useTeamUiTeamsQuery();
  const currentUserQuery = useTeamUiCurrentUserQuery();
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const canCreateTeam = currentUserQuery.data?.globalRole !== "GUEST";

  return (
    <section>
      <header className="flex flex-col gap-8 border-b border-slate-200 pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-3 text-xs font-medium tracking-[0.2em] text-slate-500 uppercase">
            My workspace
          </p>
          <h1 className="text-4xl font-bold tracking-tight text-slate-950 sm:text-5xl">
            Teams
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">
            Each team has its own members and shared work. Open one to see its
            details.
          </p>
        </div>

        {canCreateTeam && currentUserQuery.isSuccess && (
          <button
            className="inline-flex min-h-12 items-center justify-center gap-3 self-start rounded-lg bg-orange-500 px-6 text-base font-bold text-slate-950 outline-none hover:bg-orange-400 focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 sm:self-auto"
            onClick={() => setIsCreateDialogOpen(true)}
            type="button"
          >
            <span aria-hidden="true" className="text-2xl font-normal">
              +
            </span>
            Create team
          </button>
        )}
      </header>

      <div className="mt-6">
        {teamsQuery.isPending && <TeamUiTeamListLoading />}

        {teamsQuery.isError && (
          <TeamUiTeamListError
            message={getTeamUiErrorMessage(teamsQuery.error)}
            onRetry={() => void teamsQuery.refetch()}
          />
        )}

        {teamsQuery.data?.length === 0 && <TeamUiTeamListEmpty />}

        {teamsQuery.data?.map((team, index) => (
          <TeamUiTeamRow index={index} key={team.id} team={team} />
        ))}
      </div>

      {isCreateDialogOpen && (
        <TeamUiTeamFormDialog
          onClose={() => setIsCreateDialogOpen(false)}
        />
      )}
    </section>
  );
}

function getTeamUiErrorMessage(error: Error) {
  if (error instanceof TeamUiApiError && error.status === 401) {
    return "Sign in again, then retry loading your teams.";
  }

  return error.message || "Check the connection and try again.";
}
