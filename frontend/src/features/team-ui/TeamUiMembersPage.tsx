import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { TeamUiApiError } from "./TeamUiApi";
import TeamUiInviteMemberDialog from "./TeamUiInviteMemberDialog";
import TeamUiMemberActions from "./TeamUiMemberActions";
import TeamUiMemberRow from "./TeamUiMemberRow";
import { teamUiPaths } from "./TeamUiPaths";
import {
  useTeamUiMembersQuery,
  useTeamUiCurrentUserQuery,
  useTeamUiTeamQuery,
} from "./TeamUiQueries";
import TeamUiRoleGuide from "./TeamUiRoleGuide";

export default function TeamUiMembersPage() {
  const { teamId = "" } = useParams();
  const teamQuery = useTeamUiTeamQuery(teamId);
  const membersQuery = useTeamUiMembersQuery(teamId);
  const currentUserQuery = useTeamUiCurrentUserQuery();
  const [isInviteDialogOpen, setIsInviteDialogOpen] = useState(false);

  if (
    teamQuery.isPending ||
    membersQuery.isPending ||
    currentUserQuery.isPending
  ) {
    return <TeamUiMembersLoading />;
  }

  if (
    teamQuery.isError ||
    membersQuery.isError ||
    currentUserQuery.isError
  ) {
    const error =
      teamQuery.error ??
      membersQuery.error ??
      currentUserQuery.error ??
      new Error("Team members could not be loaded");

    return (
      <TeamUiMembersError error={error} />
    );
  }

  const team = teamQuery.data;
  const members = membersQuery.data;
  const currentUser = currentUserQuery.data;
  const canWrite = currentUser.globalRole !== "GUEST";
  const canInvite =
    canWrite && (team.role === "OWNER" || team.role === "MANAGER");

  return (
    <section>
      <header className="flex flex-col gap-8 border-b border-slate-200 pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs tracking-[0.16em] text-slate-500 uppercase sm:text-sm">
            <span className="text-orange-700" aria-hidden="true">
              {team.name.charAt(0).toUpperCase()}
            </span>{" "}
            {team.name}
          </p>
          <h1 className="mt-4 text-4xl font-bold tracking-tight text-slate-950 sm:text-5xl">
            Members
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">
            Team roles decide who can manage members and settings in this team.
          </p>
        </div>

        {canInvite && (
          <button
            className="inline-flex min-h-12 items-center justify-center gap-2 self-start rounded-lg bg-orange-500 px-6 text-sm font-bold text-slate-950 outline-none hover:bg-orange-400 focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 sm:self-auto"
            onClick={() => setIsInviteDialogOpen(true)}
            type="button"
          >
            <span aria-hidden="true" className="text-xl font-normal">
              +
            </span>
            Invite teammate
          </button>
        )}
      </header>

      <section className="mt-10 border border-slate-200 bg-white px-6 sm:px-8">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 py-5">
          <h2 className="text-lg font-bold text-slate-950">
            {members.length} {members.length === 1 ? "member" : "members"}
          </h2>
          <span className="rounded-md border border-slate-300 px-2.5 py-1 font-mono text-xs text-slate-600">
            YOUR ROLE · {team.role}
          </span>
        </header>

        {members.length === 0 ? (
          <p className="py-10 text-sm leading-6 text-slate-600">
            No members were returned for this team.
          </p>
        ) : (
          <ul>
            {members.map((member) => (
              <TeamUiMemberRow
                actions={
                  <TeamUiMemberActions
                    canWrite={canWrite}
                    currentUserId={currentUser.id}
                    currentUserRole={team.role}
                    member={member}
                    teamId={team.id}
                  />
                }
                key={member.userId}
                member={member}
              />
            ))}
          </ul>
        )}
      </section>

      <TeamUiRoleGuide />

      {isInviteDialogOpen && (
        <TeamUiInviteMemberDialog
          onClose={() => setIsInviteDialogOpen(false)}
          teamId={team.id}
        />
      )}
    </section>
  );
}

function TeamUiMembersLoading() {
  return (
    <div aria-label="Loading team members" className="space-y-5">
      <div className="h-4 w-44 rounded bg-slate-200" />
      <div className="h-12 w-72 rounded bg-slate-200" />
      <div className="h-5 w-xl max-w-full rounded bg-slate-200" />
      <div className="mt-10 h-72 rounded border border-slate-200 bg-white" />
    </div>
  );
}

function TeamUiMembersError({ error }: { error: Error }) {
  const forbidden = error instanceof TeamUiApiError && error.status === 403;

  return (
    <section className="border-b border-slate-200 py-12">
      <p className="font-mono text-xs tracking-[0.16em] text-red-700 uppercase">
        Members unavailable
      </p>
      <h1 className="mt-3 text-3xl font-bold text-slate-950">
        {forbidden ? "You cannot view this team" : "Members could not be loaded"}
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
