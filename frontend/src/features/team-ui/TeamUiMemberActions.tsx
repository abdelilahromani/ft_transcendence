import { useState } from "react";
import { TeamUiApiError } from "./TeamUiApi";
import {
  useTeamUiRemoveMemberMutation,
  useTeamUiUpdateRoleMutation,
} from "./TeamUiQueries";
import { TeamUiMemberRoleBadge } from "./TeamUiMemberRow";
import type { TeamUiMember, TeamUiRole } from "./TeamUiTypes";

type TeamUiMemberActionsProps = {
  canWrite: boolean;
  currentUserId: string;
  currentUserRole: TeamUiRole;
  member: TeamUiMember;
  teamId: string;
};

export default function TeamUiMemberActions({
  canWrite,
  currentUserId,
  currentUserRole,
  member,
  teamId,
}: TeamUiMemberActionsProps) {
  const updateRole = useTeamUiUpdateRoleMutation(teamId);
  const removeMember = useTeamUiRemoveMemberMutation(teamId);
  const [confirmingRemoval, setConfirmingRemoval] = useState(false);
  const isCurrentUser = member.userId === currentUserId;
  const canChangeRole =
    canWrite && currentUserRole === "OWNER" && member.role !== "OWNER";
  const canRemove =
    canWrite &&
    !isCurrentUser &&
    member.role !== "OWNER" &&
    (currentUserRole === "OWNER" ||
      (currentUserRole === "MANAGER" && member.role === "MEMBER"));
  const error = updateRole.error ?? removeMember.error;

  async function changeRole(nextRole: "MANAGER" | "MEMBER") {
    if (nextRole === member.role) {
      return;
    }

    removeMember.reset();

    try {
      await updateRole.mutateAsync({
        userId: member.userId,
        data: { role: nextRole },
      });
    } catch {
      // The mutation keeps the API error so it can be shown in this row.
    }
  }

  async function confirmRemoval() {
    updateRole.reset();

    try {
      await removeMember.mutateAsync(member.userId);
    } catch {
      setConfirmingRemoval(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {canChangeRole ? (
        <select
          aria-label={`Team role for ${member.username}`}
          className="min-h-9 rounded-md border border-slate-300 bg-white px-2 font-mono text-xs text-slate-700 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100 disabled:opacity-60"
          disabled={updateRole.isPending || removeMember.isPending}
          onChange={(event) =>
            void changeRole(event.target.value as "MANAGER" | "MEMBER")
          }
          value={member.role}
        >
          <option value="MANAGER">MANAGER</option>
          <option value="MEMBER">MEMBER</option>
        </select>
      ) : (
        <TeamUiMemberRoleBadge role={member.role} />
      )}

      {canRemove && !confirmingRemoval && (
        <button
          className="min-h-9 rounded-md border border-red-200 px-3 text-xs font-semibold text-red-700 outline-none hover:border-red-300 hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2"
          disabled={updateRole.isPending || removeMember.isPending}
          onClick={() => setConfirmingRemoval(true)}
          type="button"
        >
          Remove
        </button>
      )}

      {canRemove && confirmingRemoval && (
        <>
          <span className="text-xs text-slate-600">Remove member?</span>
          <button
            className="min-h-9 rounded-md border border-slate-300 px-3 text-xs font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-orange-500"
            disabled={removeMember.isPending}
            onClick={() => setConfirmingRemoval(false)}
            type="button"
          >
            Cancel
          </button>
          <button
            className="min-h-9 rounded-md bg-red-700 px-3 text-xs font-semibold text-white outline-none hover:bg-red-600 focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 disabled:opacity-60"
            disabled={removeMember.isPending}
            onClick={() => void confirmRemoval()}
            type="button"
          >
            {removeMember.isPending ? "Removing…" : "Confirm"}
          </button>
        </>
      )}

      {error && (
        <p aria-live="polite" className="w-full text-right text-xs text-red-700">
          {getTeamUiMemberActionError(error)}
        </p>
      )}
    </div>
  );
}

function getTeamUiMemberActionError(error: Error) {
  if (error instanceof TeamUiApiError && error.status === 403) {
    return "You do not have permission to perform this action.";
  }

  return error.message || "The member could not be updated. Try again.";
}
