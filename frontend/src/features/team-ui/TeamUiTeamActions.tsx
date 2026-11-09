import { Link } from "react-router-dom";
import { teamUiPaths } from "./TeamUiPaths";
import type { TeamUiTeam } from "./TeamUiTypes";

type TeamUiTeamActionsProps = {
  onDelete: () => void;
  onEdit: () => void;
  onLeave: () => void;
  onTransfer: () => void;
  team: TeamUiTeam;
};

export default function TeamUiTeamActions({
  onDelete,
  onEdit,
  onLeave,
  onTransfer,
  team,
}: TeamUiTeamActionsProps) {
  return (
    <div className="flex flex-wrap gap-3">
      <Link
        className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-950 outline-none hover:border-slate-400 focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
        to={teamUiPaths.members(team.id)}
      >
        View members
      </Link>

      {team.role === "OWNER" && (
        <>
          <button
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-950 outline-none hover:border-slate-400 focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
            onClick={onTransfer}
            type="button"
          >
            Transfer ownership
          </button>
          <button
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-orange-500 px-5 text-sm font-bold text-slate-950 outline-none hover:bg-orange-400 focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
            onClick={onEdit}
            type="button"
          >
            Edit team
          </button>
          <button
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-red-200 bg-white px-5 text-sm font-semibold text-red-700 outline-none hover:border-red-300 hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2"
            onClick={onDelete}
            type="button"
          >
            Delete team
          </button>
        </>
      )}

      {team.role !== "OWNER" && (
        <button
          className="inline-flex min-h-11 items-center justify-center rounded-lg border border-red-200 bg-white px-5 text-sm font-semibold text-red-700 outline-none hover:border-red-300 hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2"
          onClick={onLeave}
          type="button"
        >
          Leave team
        </button>
      )}
    </div>
  );
}
