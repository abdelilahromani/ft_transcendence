import { useState } from "react";
import { ArrowRightLeft, LogOut, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  useDeleteTeam,
  useLeaveTeam,
  useTeamMembers,
  useTransferTeamOwnership,
} from "../../hooks/useTeams";
import type { TeamRole } from "../../types/team";
import ConfirmModal from "./ConfirmModal";

type TeamAction = "transfer" | "leave" | "delete";

type Props = {
  teamId: string;
  teamName: string;
  role: TeamRole;
};

export default function TeamManagement({ teamId, teamName, role }: Props) {
  const navigate = useNavigate();
  const membersQuery = useTeamMembers(teamId, role === "OWNER");
  const transferOwnership = useTransferTeamOwnership(teamId);
  const leaveTeam = useLeaveTeam(teamId);
  const deleteTeam = useDeleteTeam(teamId);
  const [newOwnerId, setNewOwnerId] = useState("");
  const [activeAction, setActiveAction] = useState<TeamAction | null>(null);

  const ownershipCandidates = (membersQuery.data ?? []).filter(
    (member) => member.role !== "OWNER",
  );
  const newOwner = ownershipCandidates.find(
    (member) => member.userId === newOwnerId,
  );

  function openAction(action: TeamAction) {
    resetActions();
    setActiveAction(action);
  }

  function closeAction() {
    if (isActionPending()) {
      return;
    }

    resetActions();
    setActiveAction(null);
  }

  function resetActions() {
    transferOwnership.reset();
    leaveTeam.reset();
    deleteTeam.reset();
  }

  function isActionPending() {
    return (
      transferOwnership.isPending || leaveTeam.isPending || deleteTeam.isPending
    );
  }

  function actionError() {
    const error =
      activeAction === "transfer"
        ? transferOwnership.error
        : activeAction === "leave"
          ? leaveTeam.error
          : deleteTeam.error;

    return error instanceof Error ? error.message : undefined;
  }

  async function confirmAction() {
    try {
      if (activeAction === "transfer" && newOwnerId) {
        await transferOwnership.mutateAsync({ userId: newOwnerId });
        setNewOwnerId("");
        setActiveAction(null);
        return;
      }

      if (activeAction === "leave") {
        await leaveTeam.mutateAsync();
        navigate("/app/teams");
        return;
      }

      if (activeAction === "delete") {
        await deleteTeam.mutateAsync();
        navigate("/app/teams");
      }
    } catch {
      return;
    }
  }

  return (
    <section aria-labelledby="team-management-title" className="mt-8">
      <div className="mb-4 flex items-center gap-3">
        <span className="font-mono text-xs text-[#e44912]">02</span>
        <h2 id="team-management-title" className="text-lg font-bold text-[#19192f]">
          Team management
        </h2>
      </div>

      {role === "OWNER" && (
        <div className="rounded-xl border border-gray-200 bg-white p-6">
          <div className="flex items-start gap-3">
            <ArrowRightLeft className="mt-0.5 text-[#55556e]" size={19} />
            <div>
              <h3 className="font-bold text-[#19192f]">Transfer ownership</h3>
              <p className="mt-1 text-sm text-[#55556e]">
                Choose another member to become the team owner. You will become
                a manager.
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <select
              value={newOwnerId}
              onChange={(event) => setNewOwnerId(event.target.value)}
              disabled={membersQuery.isPending || ownershipCandidates.length === 0}
              className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-[#19192f] outline-none focus:border-[#ff6836] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <option value="">
                {membersQuery.isPending
                  ? "Loading members..."
                  : "Select a new owner"}
              </option>
              {ownershipCandidates.map((member) => (
                <option key={member.userId} value={member.userId}>
                  {member.username} · {member.role}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => openAction("transfer")}
              disabled={!newOwnerId}
              className="cursor-pointer rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-bold text-[#19192f] hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Transfer ownership
            </button>
          </div>

          {membersQuery.isError && (
            <p className="mt-3 text-sm text-red-600">
              Could not load members for ownership transfer.
            </p>
          )}
          {!membersQuery.isPending &&
            !membersQuery.isError &&
            ownershipCandidates.length === 0 && (
              <p className="mt-3 text-sm text-[#55556e]">
                Add another member before transferring ownership.
              </p>
            )}
        </div>
      )}

      <div className="mt-4 rounded-xl border border-red-200 bg-white p-6">
        <p className="font-mono text-xs tracking-[0.16em] text-red-600">
          DANGER ZONE
        </p>

        {role === "OWNER" ? (
          <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Trash2 className="mt-0.5 text-red-600" size={19} />
              <div>
                <h3 className="font-bold text-[#19192f]">Delete this team</h3>
                <p className="mt-1 text-sm text-[#55556e]">
                  Permanently remove the team and all of its memberships.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => openAction("delete")}
              className="shrink-0 cursor-pointer rounded-lg border border-red-300 px-4 py-2.5 text-sm font-bold text-red-700 hover:bg-red-50"
            >
              Delete team
            </button>
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <LogOut className="mt-0.5 text-red-600" size={19} />
              <div>
                <h3 className="font-bold text-[#19192f]">Leave this team</h3>
                <p className="mt-1 text-sm text-[#55556e]">
                  You will lose access to the team and its shared work.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => openAction("leave")}
              className="shrink-0 cursor-pointer rounded-lg border border-red-300 px-4 py-2.5 text-sm font-bold text-red-700 hover:bg-red-50"
            >
              Leave team
            </button>
          </div>
        )}
      </div>

      {activeAction && (
        <ConfirmModal
          title={getConfirmTitle(activeAction, teamName)}
          description={getConfirmDescription(
            activeAction,
            teamName,
            newOwner?.username,
          )}
          confirmLabel={getConfirmLabel(activeAction)}
          pendingLabel={getPendingLabel(activeAction)}
          tone={activeAction === "transfer" ? "primary" : "danger"}
          isPending={isActionPending()}
          error={actionError()}
          onClose={closeAction}
          onConfirm={() => void confirmAction()}
        />
      )}
    </section>
  );
}

function getConfirmTitle(action: TeamAction, teamName: string) {
  if (action === "transfer") return "Transfer team ownership?";
  if (action === "leave") return `Leave ${teamName}?`;
  return `Delete ${teamName}?`;
}

function getConfirmDescription(
  action: TeamAction,
  teamName: string,
  newOwnerName?: string,
) {
  if (action === "transfer") {
    return `${newOwnerName ?? "This member"} will become the owner of ${teamName}. Your role will change to manager.`;
  }

  if (action === "leave") {
    return "You will lose access to this team and its shared work.";
  }

  return "This permanently deletes the team and cannot be undone.";
}

function getConfirmLabel(action: TeamAction) {
  if (action === "transfer") return "Transfer ownership";
  if (action === "leave") return "Leave team";
  return "Delete team";
}

function getPendingLabel(action: TeamAction) {
  if (action === "transfer") return "Transferring...";
  if (action === "leave") return "Leaving...";
  return "Deleting...";
}
