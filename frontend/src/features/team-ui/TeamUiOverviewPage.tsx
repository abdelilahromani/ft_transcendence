import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { TeamUiApiError } from "./TeamUiApi";
import TeamUiConfirmDialog from "./TeamUiConfirmDialog";
import { teamUiPaths } from "./TeamUiPaths";
import {
  useTeamUiDeleteTeamMutation,
  useTeamUiLeaveTeamMutation,
  useTeamUiTeamQuery,
} from "./TeamUiQueries";
import TeamUiTeamActions from "./TeamUiTeamActions";
import TeamUiTeamFormDialog from "./TeamUiTeamFormDialog";
import TeamUiTransferOwnerDialog from "./TeamUiTransferOwnerDialog";

type TeamUiConfirmAction = "delete" | "leave" | null;

export default function TeamUiOverviewPage() {
  const { teamId = "" } = useParams();
  const navigate = useNavigate();
  const teamQuery = useTeamUiTeamQuery(teamId);
  const deleteTeam = useTeamUiDeleteTeamMutation(teamId);
  const leaveTeam = useTeamUiLeaveTeamMutation(teamId);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isTransferDialogOpen, setIsTransferDialogOpen] = useState(false);
  const [confirmAction, setConfirmAction] =
    useState<TeamUiConfirmAction>(null);

  async function confirmDeleteTeam() {
    try {
      await deleteTeam.mutateAsync();
      navigate(teamUiPaths.teams);
    } catch {
      // The mutation keeps the API error so the dialog can show it.
    }
  }

  async function confirmLeaveTeam() {
    try {
      await leaveTeam.mutateAsync();
      navigate(teamUiPaths.teams);
    } catch {
      // The mutation keeps the API error so the dialog can show it.
    }
  }

  if (teamQuery.isPending) {
    return <TeamUiOverviewLoading />;
  }

  if (teamQuery.isError) {
    return <TeamUiOverviewError error={teamQuery.error} />;
  }

  const team = teamQuery.data;

  return (
    <section>
      <header className="flex flex-col gap-8 border-b border-slate-200 pb-8 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="flex flex-wrap items-center gap-2 font-mono text-xs tracking-[0.16em] text-slate-500 uppercase sm:text-sm">
            <span className="text-orange-700" aria-hidden="true">
              {team.name.charAt(0).toUpperCase()}
            </span>
            <span>Team overview</span>
            <span aria-hidden="true">·</span>
            <span>Since {formatTeamUiDate(team.createdAt)}</span>
          </p>
          <h1 className="mt-4 text-4xl font-bold tracking-tight text-slate-950 sm:text-5xl">
            {team.name}
          </h1>
          <p className="mt-4 max-w-3xl text-base leading-7 text-slate-600 sm:text-lg">
            {team.description || "No description added yet."}
          </p>
        </div>

        <TeamUiTeamActions
          onDelete={() => {
            deleteTeam.reset();
            setConfirmAction("delete");
          }}
          onEdit={() => setIsEditDialogOpen(true)}
          onLeave={() => {
            leaveTeam.reset();
            setConfirmAction("leave");
          }}
          onTransfer={() => setIsTransferDialogOpen(true)}
          team={team}
        />
      </header>

      <div className="mt-10 grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(18rem,0.6fr)]">
        <section className="border border-slate-200 bg-white">
          <header className="border-b border-slate-200 px-6 py-5">
            <p className="font-mono text-xs tracking-[0.16em] text-orange-700 uppercase">
              Team details
            </p>
            <h2 className="mt-2 text-xl font-bold text-slate-950">
              Your place in this team
            </h2>
          </header>

          <dl className="grid sm:grid-cols-3">
            <TeamUiOverviewDetail label="Your role" value={team.role} />
            <TeamUiOverviewDetail
              label="Members"
              value={`${team.memberCount} ${team.memberCount === 1 ? "person" : "people"}`}
            />
            <TeamUiOverviewDetail
              label="Joined"
              value={formatTeamUiDate(team.joinedAt)}
            />
          </dl>
        </section>

        <aside className="border border-slate-200 bg-white px-6 py-6">
          <p className="font-mono text-xs tracking-[0.16em] text-orange-700 uppercase">
            Members
          </p>
          <h2 className="mt-2 text-xl font-bold text-slate-950">
            Work with your team
          </h2>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            See who belongs to this team and which role each person has.
          </p>
          <Link
            className="mt-6 inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-950 outline-none hover:border-slate-400 focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
            to={teamUiPaths.members(team.id)}
          >
            Open members
          </Link>
        </aside>
      </div>

      {isEditDialogOpen && (
        <TeamUiTeamFormDialog
          onClose={() => setIsEditDialogOpen(false)}
          team={team}
        />
      )}

      {isTransferDialogOpen && (
        <TeamUiTransferOwnerDialog
          onClose={() => setIsTransferDialogOpen(false)}
          teamId={team.id}
        />
      )}

      {confirmAction === "delete" && (
        <TeamUiConfirmDialog
          confirmLabel="Delete team"
          description={`Delete ${team.name} permanently? Its memberships and team data will be removed. This action cannot be undone.`}
          error={deleteTeam.error}
          isPending={deleteTeam.isPending}
          onClose={() => setConfirmAction(null)}
          onConfirm={() => void confirmDeleteTeam()}
          title="Delete this team?"
        />
      )}

      {confirmAction === "leave" && (
        <TeamUiConfirmDialog
          confirmLabel="Leave team"
          description={`Leave ${team.name}? You will lose access to its members and shared work until someone adds you again.`}
          error={leaveTeam.error}
          isPending={leaveTeam.isPending}
          onClose={() => setConfirmAction(null)}
          onConfirm={() => void confirmLeaveTeam()}
          title="Leave this team?"
        />
      )}
    </section>
  );
}

type TeamUiOverviewDetailProps = {
  label: string;
  value: string;
};

function TeamUiOverviewDetail({
  label,
  value,
}: TeamUiOverviewDetailProps) {
  return (
    <div className="border-b border-slate-200 px-6 py-6 last:border-b-0 sm:border-r sm:border-b-0 sm:last:border-r-0">
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="mt-2 font-mono text-sm font-semibold text-slate-950">
        {value}
      </dd>
    </div>
  );
}

function TeamUiOverviewLoading() {
  return (
    <div aria-label="Loading team" className="space-y-5">
      <div className="h-4 w-64 rounded bg-slate-200" />
      <div className="h-12 w-80 max-w-full rounded bg-slate-200" />
      <div className="h-5 w-xl max-w-full rounded bg-slate-200" />
      <div className="mt-10 h-52 rounded border border-slate-200 bg-white" />
    </div>
  );
}

function TeamUiOverviewError({ error }: { error: Error }) {
  const notFound = error instanceof TeamUiApiError && error.status === 404;

  return (
    <section className="border-b border-slate-200 py-12">
      <p className="font-mono text-xs tracking-[0.16em] text-red-700 uppercase">
        Team unavailable
      </p>
      <h1 className="mt-3 text-3xl font-bold text-slate-950">
        {notFound ? "Team not found" : "Team could not be loaded"}
      </h1>
      <p className="mt-3 max-w-xl leading-7 text-slate-600">
        {error.message || "Return to your teams and try again."}
      </p>
      <Link
        className="mt-6 inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-950 outline-none hover:border-slate-400 focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
        to={teamUiPaths.teams}
      >
        Back to teams
      </Link>
    </section>
  );
}

function formatTeamUiDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unknown date";
  }

  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}
