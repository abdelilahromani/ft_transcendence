import { useState } from "react";
import { LogOut, Pencil, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useDeleteTeam, useLeaveTeam } from "../../hooks/useTeams";
import { getApiFormError } from "../../utils/apiClient";
import ConfirmModal from "./ConfirmModal";

type TeamAction = "leave" | "delete";

type Props = {
  teamId: string;
  teamName: string;
  canEditTeam: boolean;
  canDeleteTeam: boolean;
  onEdit: () => void;
};

export default function TeamManagement({
  teamId,
  teamName,
  canEditTeam,
  canDeleteTeam,
  onEdit,
}: Props) {
  const navigate = useNavigate();
  const leaveTeam = useLeaveTeam(teamId);
  const deleteTeam = useDeleteTeam(teamId);
  const [activeAction, setActiveAction] = useState<TeamAction | null>(null);

  function openAction(action: TeamAction) {
    leaveTeam.reset();
    deleteTeam.reset();
    setActiveAction(action);
  }

  function closeAction() {
    if (leaveTeam.isPending || deleteTeam.isPending) return;

    leaveTeam.reset();
    deleteTeam.reset();
    setActiveAction(null);
  }

  async function confirmAction() {
    try {
      if (activeAction === "leave") {
        await leaveTeam.mutateAsync();
      } else if (activeAction === "delete") {
        await deleteTeam.mutateAsync();
      }

      navigate("/app/teams");
    } catch {
      return;
    }
  }

  const actionMutation = activeAction === "leave" ? leaveTeam : deleteTeam;

  return (
    <section aria-labelledby="team-management-title" className="mt-8">
      <h2
        id="team-management-title"
        className="mb-4 text-lg font-bold text-[#19192f]"
      >
        Team management
      </h2>

      {canEditTeam && (
        <div className="rounded-xl border border-gray-200 bg-white p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Pencil className="mt-0.5 text-[#55556e]" size={19} />
              <div>
                <h3 className="font-bold text-[#19192f]">Edit team details</h3>
                <p className="mt-1 text-sm text-[#55556e]">
                  Update the team name and description.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onEdit}
              className="shrink-0 cursor-pointer rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-bold text-[#19192f] hover:border-[#ff9a78] hover:bg-[#fff7f3]"
            >
              Edit team
            </button>
          </div>
        </div>
      )}

      <div
        className={`rounded-xl border border-red-200 bg-white p-6 ${canEditTeam ? "mt-4" : ""}`}
      >
        <p className="font-mono text-xs tracking-[0.16em] text-red-600">
          DANGER ZONE
        </p>

        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            {canDeleteTeam ? (
              <Trash2 className="mt-0.5 text-red-600" size={19} />
            ) : (
              <LogOut className="mt-0.5 text-red-600" size={19} />
            )}
            <div>
              <h3 className="font-bold text-[#19192f]">
                {canDeleteTeam ? "Delete this team" : "Leave this team"}
              </h3>
              <p className="mt-1 text-sm text-[#55556e]">
                {canDeleteTeam
                  ? "Permanently remove the team and all of its memberships."
                  : "You will lose access to the team and its shared work."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => openAction(canDeleteTeam ? "delete" : "leave")}
            className="shrink-0 cursor-pointer rounded-lg border border-red-300 px-4 py-2.5 text-sm font-bold text-red-700 hover:bg-red-50"
          >
            {canDeleteTeam ? "Delete team" : "Leave team"}
          </button>
        </div>
      </div>

      {activeAction && (
        <ConfirmModal
          title={
            activeAction === "leave"
              ? `Leave ${teamName}?`
              : `Delete ${teamName}?`
          }
          description={
            activeAction === "leave"
              ? "You will lose access to this team and its shared work."
              : "This permanently deletes the team and cannot be undone."
          }
          confirmLabel={activeAction === "leave" ? "Leave team" : "Delete team"}
          pendingLabel={activeAction === "leave" ? "Leaving..." : "Deleting..."}
          tone="danger"
          isPending={actionMutation.isPending}
          error={
            actionMutation.error
              ? getApiFormError(
                  actionMutation.error,
                  "Could not complete this team action.",
                )
              : undefined
          }
          onClose={closeAction}
          onConfirm={() => void confirmAction()}
        />
      )}
    </section>
  );
}
