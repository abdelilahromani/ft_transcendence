import {
  ArrowRight,
  Check,
  Inbox,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  useAcceptTeamInvitation,
  useMyTeamInvitations,
  useRefuseTeamInvitation,
} from "../../hooks/useTeamInvitations";
import { useTeams } from "../../hooks/useTeams";
import type { TeamInvitation } from "../../types/teamInvitation";
import {
  formatTeamDate,
  getTeamColor,
  getTeamInitials,
} from "../../utils/teamDisplay";
import { getApiErrorMessage } from "../../utils/apiClient";

export default function Invitations() {
  const invitationsQuery = useMyTeamInvitations();
  const teamsQuery = useTeams();
  const acceptInvitation = useAcceptTeamInvitation();
  const refuseInvitation = useRefuseTeamInvitation();
  const invitations = invitationsQuery.data ?? [];
  const accessibleTeamIds = new Set(
    (teamsQuery.data ?? []).map((team) => team.id),
  );
  const pendingInvitations = invitations.filter(
    (invitation) => invitation.status === "PENDING",
  );
  const invitationHistory = invitations.filter(
    (invitation) => invitation.status !== "PENDING",
  );
  const isActing = acceptInvitation.isPending || refuseInvitation.isPending;

  async function handleAccept(invitationId: string) {
    acceptInvitation.reset();
    refuseInvitation.reset();

    try {
      await acceptInvitation.mutateAsync(invitationId);
    } catch {
      return;
    }
  }

  async function handleRefuse(invitationId: string) {
    acceptInvitation.reset();
    refuseInvitation.reset();

    try {
      await refuseInvitation.mutateAsync(invitationId);
    } catch {
      return;
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-10 sm:px-8">
      <header className="border-b border-gray-200 pb-8">
        <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#c54c25]">
          Team access
        </p>
        <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-4xl font-bold tracking-tight text-[#19192f]">
              Invitations
            </h1>
            <p className="mt-3 max-w-2xl text-base leading-7 text-[#55556e]">
              A team appears in your workspace only after you accept its
              invitation.
            </p>
          </div>
          {!invitationsQuery.isPending && !invitationsQuery.isError && (
            <span className="w-fit rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-700">
              {pendingInvitations.length} awaiting response
            </span>
          )}
        </div>
      </header>

      {invitationsQuery.isPending ? (
        <InvitationPageLoading />
      ) : invitationsQuery.isError ? (
        <div className="mt-8 rounded-2xl border border-gray-200 bg-white px-6 py-12 text-center">
          <Inbox className="mx-auto text-gray-400" size={28} />
          <h2 className="mt-4 text-lg font-bold text-[#19192f]">
            Could not load invitations
          </h2>
          <p className="mt-2 text-sm text-[#55556e]">
            {invitationsQuery.error instanceof Error
              ? invitationsQuery.error.message
              : "Try loading your invitations again."}
          </p>
          <button
            type="button"
            onClick={() => void invitationsQuery.refetch()}
            className="mt-5 cursor-pointer rounded-lg border border-gray-300 px-4 py-2 text-sm font-bold text-[#19192f] hover:bg-gray-50"
          >
            Try again
          </button>
        </div>
      ) : invitations.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-gray-200 bg-white px-6 py-14 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#fff2ed] text-[#c54c25]">
            <Inbox aria-hidden="true" size={22} />
          </span>
          <h2 className="mt-4 text-lg font-bold text-[#19192f]">
            Your invitation inbox is clear
          </h2>
          <p className="mt-2 text-sm text-[#55556e]">
            New team invitations will appear here.
          </p>
        </div>
      ) : (
        <>
          <section aria-labelledby="pending-invitations-title" className="mt-8">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2
                  id="pending-invitations-title"
                  className="text-xl font-bold text-[#19192f]"
                >
                  Needs your response
                </h2>
                <p className="mt-1 text-sm text-[#55556e]">
                  Accept to join, or refuse without changing team access.
                </p>
              </div>
              <span className="font-mono text-xs text-[#77778c]">
                {pendingInvitations.length} PENDING
              </span>
            </div>

            {pendingInvitations.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-gray-300 bg-white px-5 py-8 text-center text-sm text-[#55556e]">
                No invitations need your response.
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {pendingInvitations.map((invitation) => (
                  <PendingInvitationCard
                    key={invitation.id}
                    invitation={invitation}
                    isAccepting={
                      acceptInvitation.isPending &&
                      acceptInvitation.variables === invitation.id
                    }
                    isRefusing={
                      refuseInvitation.isPending &&
                      refuseInvitation.variables === invitation.id
                    }
                    error={
                      acceptInvitation.isError &&
                      acceptInvitation.variables === invitation.id
                        ? getApiErrorMessage(
                            acceptInvitation.error,
                            "Could not accept this invitation.",
                          )
                        : refuseInvitation.isError &&
                            refuseInvitation.variables === invitation.id
                          ? getApiErrorMessage(
                              refuseInvitation.error,
                              "Could not refuse this invitation.",
                            )
                          : undefined
                    }
                    disabled={isActing}
                    onAccept={() => void handleAccept(invitation.id)}
                    onRefuse={() => void handleRefuse(invitation.id)}
                  />
                ))}
              </div>
            )}
          </section>

          {invitationHistory.length > 0 && (
            <section aria-labelledby="invitation-history-title" className="mt-12">
              <h2
                id="invitation-history-title"
                className="text-xl font-bold text-[#19192f]"
              >
                History
              </h2>
              <p className="mt-1 text-sm text-[#55556e]">
                Invitations you already answered.
              </p>

              <div className="mt-4 divide-y divide-gray-200 overflow-hidden rounded-xl border border-gray-200 bg-white">
                {invitationHistory.map((invitation) => (
                  <InvitationHistoryRow
                    key={invitation.id}
                    invitation={invitation}
                    canOpenTeam={accessibleTeamIds.has(invitation.teamId)}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

type PendingCardProps = {
  invitation: TeamInvitation;
  isAccepting: boolean;
  isRefusing: boolean;
  disabled: boolean;
  error?: string;
  onAccept: () => void;
  onRefuse: () => void;
};

function PendingInvitationCard({
  invitation,
  isAccepting,
  isRefusing,
  disabled,
  error,
  onAccept,
  onRefuse,
}: PendingCardProps) {
  return (
    <article className="relative overflow-hidden rounded-2xl border border-gray-200 bg-white p-5 shadow-[0_8px_28px_rgba(25,25,47,0.05)] sm:p-6">
      <span className="absolute inset-y-0 left-0 w-1 bg-[#ff6836]" />
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <TeamMark invitation={invitation} />

        <div className="min-w-0 flex-1">
          <h3 className="truncate text-lg font-bold text-[#19192f]">
            {invitation.team.name}
          </h3>
          <div className="mt-2 flex items-center gap-2">
            {invitation.inviter.avatarUrl ? (
              <img
                src={invitation.inviter.avatarUrl}
                alt=""
                className="size-6 rounded-full object-cover"
              />
            ) : (
              <span className="flex size-6 items-center justify-center rounded-full bg-[#19192f] text-[9px] font-bold text-white">
                {getTeamInitials(invitation.inviter.username)}
              </span>
            )}
            <p className="text-sm text-[#55556e]">
              Invited by{" "}
              <span className="font-bold text-[#19192f]">
                {invitation.inviter.username}
              </span>{" "}
              · {formatTeamDate(invitation.createdAt)}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={onRefuse}
            disabled={disabled}
            className="cursor-pointer rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-bold text-[#19192f] hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isRefusing ? "Refusing..." : "Refuse"}
          </button>
          <button
            type="button"
            onClick={onAccept}
            disabled={disabled}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#ff6836] px-4 py-2.5 text-sm font-bold text-[#19192f] hover:bg-[#f45a27] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Check aria-hidden="true" size={16} />
            {isAccepting ? "Accepting..." : "Accept"}
          </button>
        </div>
      </div>
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {error}
        </p>
      )}
    </article>
  );
}

function InvitationHistoryRow({
  invitation,
  canOpenTeam,
}: {
  invitation: TeamInvitation;
  canOpenTeam: boolean;
}) {
  const accepted = invitation.status === "ACCEPTED";

  return (
    <div className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center">
      <TeamMark invitation={invitation} compact />
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold text-[#19192f]">
          {invitation.team.name}
        </p>
        <p className="mt-0.5 text-sm text-[#55556e]">
          Invited by {invitation.inviter.username} ·{" "}
          {formatTeamDate(invitation.createdAt)}
        </p>
      </div>
      <span
        className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${
          accepted
            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
            : "border-red-200 bg-red-50 text-red-700"
        }`}
      >
        {accepted ? (
          <Check aria-hidden="true" size={13} />
        ) : (
          <X aria-hidden="true" size={13} />
        )}
        {accepted ? "Accepted" : "Refused"}
      </span>
      {accepted && canOpenTeam ? (
        <Link
          to={`/app/teams/${invitation.teamId}`}
          className="inline-flex w-fit items-center gap-1.5 text-sm font-bold text-[#c54c25] hover:text-[#9e3818]"
        >
          Open team
          <ArrowRight aria-hidden="true" size={14} />
        </Link>
      ) : (
        <span className="hidden w-[85px] sm:block" />
      )}
    </div>
  );
}

function TeamMark({
  invitation,
  compact = false,
}: {
  invitation: TeamInvitation;
  compact?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-xl font-bold text-white ${
        compact ? "size-10 text-xs" : "size-14 text-sm"
      }`}
      style={{ backgroundColor: getTeamColor(invitation.teamId) }}
    >
      {getTeamInitials(invitation.team.name)}
    </span>
  );
}

function InvitationPageLoading() {
  return (
    <div className="mt-8 space-y-4" aria-label="Loading invitations">
      {[1, 2].map((item) => (
        <div
          key={item}
          className="h-28 animate-pulse rounded-2xl border border-gray-200 bg-white p-5"
        >
          <div className="h-full max-w-lg rounded-xl bg-gray-100" />
        </div>
      ))}
    </div>
  );
}
