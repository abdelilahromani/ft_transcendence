import { useState } from "react";
import {
  Check,
  Clock3,
  RefreshCw,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import {
  useCancelTeamInvitation,
  useResendTeamInvitation,
} from "../../hooks/useTeamInvitations";
import type {
  TeamInvitation,
  TeamInvitationStatus,
} from "../../types/teamInvitation";
import {
  formatTeamDate,
  getTeamColor,
  getTeamInitials,
} from "../../utils/teamDisplay";
import { getApiFormError } from "../../utils/apiClient";
import ConfirmModal from "./ConfirmModal";

type Props = {
  teamId: string;
  invitations: TeamInvitation[];
  isPending: boolean;
  isError: boolean;
  error: unknown;
  canInvite: boolean;
  onRetry: () => void;
  onInvite: () => void;
};

const statusDetails = {
  PENDING: {
    label: "Pending",
    icon: Clock3,
    style: "border-amber-200 bg-amber-50 text-amber-700",
    dot: "bg-amber-500",
  },
  ACCEPTED: {
    label: "Accepted",
    icon: Check,
    style: "border-emerald-200 bg-emerald-50 text-emerald-700",
    dot: "bg-emerald-500",
  },
  REFUSED: {
    label: "Refused",
    icon: X,
    style: "border-red-200 bg-red-50 text-red-700",
    dot: "bg-red-500",
  },
} satisfies Record<
  TeamInvitationStatus,
  {
    label: string;
    icon: typeof Clock3;
    style: string;
    dot: string;
  }
>;

const statuses: TeamInvitationStatus[] = [
  "PENDING",
  "ACCEPTED",
  "REFUSED",
];

export default function TeamInvitationDashboard({
  teamId,
  invitations,
  isPending,
  isError,
  error,
  canInvite,
  onRetry,
  onInvite,
}: Props) {
  const resendInvitation = useResendTeamInvitation();
  const cancelInvitation = useCancelTeamInvitation(teamId);
  const [invitationToDelete, setInvitationToDelete] =
    useState<TeamInvitation | null>(null);

  async function handleResend(invitationId: string) {
    cancelInvitation.reset();
    resendInvitation.reset();

    try {
      await resendInvitation.mutateAsync(invitationId);
    } catch {
      return;
    }
  }

  function openDeleteConfirmation(invitation: TeamInvitation) {
    resendInvitation.reset();
    cancelInvitation.reset();
    setInvitationToDelete(invitation);
  }

  function closeDeleteConfirmation() {
    if (!cancelInvitation.isPending) {
      cancelInvitation.reset();
      setInvitationToDelete(null);
    }
  }

  async function handleDelete() {
    if (!invitationToDelete) {
      return;
    }

    try {
      await cancelInvitation.mutateAsync(invitationToDelete.id);
      setInvitationToDelete(null);
    } catch {
      return;
    }
  }

  return (
    <section aria-labelledby="invitation-dashboard-title" className="mt-8">
      <h2
        id="invitation-dashboard-title"
        className="mb-4 text-lg font-bold text-[#19192f]"
      >
        Invitation management
      </h2>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="border-b border-gray-200 bg-[#fafafd] px-5 py-5 sm:px-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h3 className="text-xl font-bold text-[#19192f]">
                Invitations
              </h3>
              <p className="mt-1.5 max-w-xl text-sm leading-6 text-[#55556e]">
                Sending an invitation does not grant access. A person appears
                in the member list only after accepting.
              </p>
            </div>

            <div className="flex shrink-0 flex-col gap-4 sm:items-end">
              {canInvite && (
                <button
                  type="button"
                  onClick={onInvite}
                  className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#ff6836] px-5 py-3 text-sm font-bold text-[#19192f] transition hover:bg-[#f45a27] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#ff6836]/20"
                >
                  <UserPlus aria-hidden="true" size={18} />
                  Invite member
                </button>
              )}

              <div
                aria-label="Invitation status totals"
                className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#55556e]"
              >
                {statuses.map((status) => (
                  <span key={status} className="inline-flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`size-2 rounded-full ${statusDetails[status].dot}`}
                    />
                    <span className="font-bold text-[#19192f]">
                      {
                        invitations.filter(
                          (invitation) => invitation.status === status,
                        ).length
                      }
                    </span>
                    {statusDetails[status].label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {isPending ? (
          <InvitationLoading />
        ) : isError ? (
          <div className="px-6 py-10 text-center">
            <p role="alert" className="font-bold text-[#19192f]">
              Could not load invitations
            </p>
            <p className="mt-1 text-sm text-[#55556e]">
              {error instanceof Error
                ? error.message
                : "Try loading the invitation queue again."}
            </p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-4 cursor-pointer rounded-lg border border-gray-300 px-4 py-2 text-sm font-bold text-[#19192f] hover:bg-gray-50"
            >
              Try again
            </button>
          </div>
        ) : invitations.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-[#fff2ed] text-[#c54c25]">
              <UserPlus aria-hidden="true" size={20} />
            </span>
            <h3 className="mt-3 font-bold text-[#19192f]">
              No invitations yet
            </h3>
            <p className="mt-1 text-sm text-[#55556e]">
              Use “Invite member” to send the first request.
            </p>
          </div>
        ) : (
          <div>
            <div className="hidden grid-cols-[minmax(0,1fr)_auto_auto_minmax(190px,auto)] gap-5 border-b border-gray-200 px-5 py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-[#77778c] md:grid">
              <span>User</span>
              <span>Status</span>
              <span>Sent</span>
              <span className="text-right">Actions</span>
            </div>

            <div className="divide-y divide-gray-200">
              {invitations.map((invitation) => (
                <InvitationRow
                  key={invitation.id}
                  invitation={invitation}
                  isResending={
                    resendInvitation.isPending &&
                    resendInvitation.variables === invitation.id
                  }
                  isDeleting={
                    cancelInvitation.isPending &&
                    invitationToDelete?.id === invitation.id
                  }
                  actionError={
                    resendInvitation.isError &&
                    resendInvitation.variables === invitation.id
                      ? getApiFormError(
                          resendInvitation.error,
                          "Could not resend this invitation.",
                        )
                      : undefined
                  }
                  onResend={() => void handleResend(invitation.id)}
                  onDelete={() => openDeleteConfirmation(invitation)}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {invitationToDelete && (
        <ConfirmModal
          title={
            invitationToDelete.status === "PENDING"
              ? `Cancel ${invitationToDelete.invitee.username}'s invitation?`
              : `Delete ${invitationToDelete.invitee.username}'s invitation?`
          }
          description={
            invitationToDelete.status === "PENDING"
              ? "They will no longer be able to accept this invitation."
              : "This removes the refused request from the invitation queue."
          }
          confirmLabel={
            invitationToDelete.status === "PENDING"
              ? "Cancel invitation"
              : "Delete invitation"
          }
          pendingLabel="Removing..."
          isPending={cancelInvitation.isPending}
          error={
            cancelInvitation.error instanceof Error
              ? cancelInvitation.error.message
              : undefined
          }
          onClose={closeDeleteConfirmation}
          onConfirm={() => void handleDelete()}
        />
      )}
    </section>
  );
}

type InvitationRowProps = {
  invitation: TeamInvitation;
  isResending: boolean;
  isDeleting: boolean;
  actionError?: string;
  onResend: () => void;
  onDelete: () => void;
};

function InvitationRow({
  invitation,
  isResending,
  isDeleting,
  actionError,
  onResend,
  onDelete,
}: InvitationRowProps) {
  const status = statusDetails[invitation.status];
  const StatusIcon = status.icon;
  const isBusy = isResending || isDeleting;

  return (
    <div className="grid gap-4 px-5 py-4 md:grid-cols-[minmax(0,1fr)_auto_auto_minmax(190px,auto)] md:items-center">
      <div className="flex min-w-0 items-center gap-3">
        {invitation.invitee.avatarUrl ? (
          <img
            src={invitation.invitee.avatarUrl}
            alt=""
            className="size-10 shrink-0 rounded-full object-cover"
          />
        ) : (
          <span
            className="flex size-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
            style={{ backgroundColor: getTeamColor(invitation.inviteeId) }}
          >
            {getTeamInitials(invitation.invitee.username)}
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate font-bold text-[#19192f]">
            {invitation.invitee.username}
          </p>
          <p className="truncate text-sm text-[#55556e]">
            Invited by {invitation.inviter.username}
          </p>
        </div>
      </div>

      <span
        className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${status.style}`}
      >
        <StatusIcon aria-hidden="true" size={13} />
        {status.label}
      </span>

      <p className="text-sm text-[#55556e]">
        <span className="mr-1 md:hidden">Sent</span>
        {formatTeamDate(invitation.createdAt)}
      </p>

      <div className="flex flex-wrap items-center gap-2 md:justify-end">
        {invitation.status === "PENDING" && (
          <button
            type="button"
            onClick={onDelete}
            disabled={isBusy}
            className="cursor-pointer rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-bold text-[#19192f] hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isDeleting ? "Cancelling..." : "Cancel"}
          </button>
        )}

        {invitation.status === "REFUSED" && (
          <>
            <button
              type="button"
              onClick={onResend}
              disabled={isBusy}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#ff6836] px-3 py-2 text-xs font-bold text-[#19192f] hover:bg-[#f45a27] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw aria-hidden="true" size={13} />
              {isResending ? "Sending..." : "Send again"}
            </button>
            <button
              type="button"
              onClick={onDelete}
              disabled={isBusy}
              aria-label={`Delete invitation for ${invitation.invitee.username}`}
              className="cursor-pointer rounded-lg border border-gray-300 p-2 text-[#55556e] hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 aria-hidden="true" size={15} />
            </button>
          </>
        )}

        {invitation.status === "ACCEPTED" && (
          <span className="text-xs font-bold text-emerald-700">
            Member joined
          </span>
        )}

        {actionError && (
          <p role="alert" className="w-full text-xs text-red-600 md:text-right">
            {actionError}
          </p>
        )}
      </div>
    </div>
  );
}

function InvitationLoading() {
  return (
    <div className="divide-y divide-gray-200" aria-label="Loading invitations">
      {[1, 2].map((item) => (
        <div
          key={item}
          className="grid animate-pulse gap-4 px-5 py-4 md:grid-cols-[1fr_auto_auto_190px]"
        >
          <div className="h-10 max-w-64 rounded-lg bg-gray-100" />
          <div className="h-7 w-20 rounded-full bg-gray-100" />
          <div className="h-5 w-24 rounded bg-gray-100" />
          <div className="h-8 w-28 justify-self-end rounded bg-gray-100" />
        </div>
      ))}
    </div>
  );
}
