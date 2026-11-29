import { History, ShieldOff } from "lucide-react";
import { useTeamHistory } from "../../hooks/useTeams";
import type { TeamHistoryEntry } from "../../types/team";
import {
  formatTeamDate,
  getTeamColor,
  getTeamInitials,
  getTeamRoleStyle,
} from "../../utils/teamDisplay";

export default function TeamHistory() {
  const historyQuery = useTeamHistory();
  const history = historyQuery.data ?? [];

  return (
    <div className="mx-auto max-w-5xl px-6 py-10 sm:px-8">
      <header className="border-b border-gray-200 pb-8">
        <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#c54c25]">
          Past memberships
        </p>
        <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-4xl font-bold tracking-tight text-[#19192f]">
              Team history
            </h1>
            <p className="mt-3 max-w-2xl text-base leading-7 text-[#55556e]">
              Teams you left or were removed from. These records are read-only
              and do not restore team access.
            </p>
          </div>

          {!historyQuery.isPending && !historyQuery.isError && (
            <span className="w-fit rounded-full border border-gray-200 bg-white px-3 py-1.5 font-mono text-xs text-[#55556e]">
              {history.length} {history.length === 1 ? "period" : "periods"}
            </span>
          )}
        </div>
      </header>

      {historyQuery.isPending ? (
        <TeamHistoryLoading />
      ) : historyQuery.isError ? (
        <TeamHistoryError
          error={historyQuery.error}
          onRetry={() => void historyQuery.refetch()}
        />
      ) : history.length === 0 ? (
        <TeamHistoryEmpty />
      ) : (
        <section aria-labelledby="membership-periods-title" className="mt-8">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2
                id="membership-periods-title"
                className="text-xl font-bold text-[#19192f]"
              >
                Previous team periods
              </h2>
              <p className="mt-1 text-sm text-[#55556e]">
                Most recently ended membership first.
              </p>
            </div>
            <span className="hidden font-mono text-[10px] uppercase tracking-[0.16em] text-[#77778c] sm:block">
              Read only
            </span>
          </div>

          <div className="relative mt-6 ml-3 space-y-4 border-l border-gray-300 pl-7">
            {history.map((entry) => (
              <TeamHistoryCard key={entry.id} entry={entry} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function TeamHistoryCard({ entry }: { entry: TeamHistoryEntry }) {
  const wasRemoved = entry.endedReason === "REMOVED";

  return (
    <article className="relative rounded-xl border border-gray-200 bg-white p-5 shadow-[0_8px_24px_rgba(25,25,47,0.04)] sm:p-6">
      <span
        aria-hidden="true"
        className={`absolute -left-[2.15rem] top-7 size-3 rounded-full border-[3px] border-[#f7f8fa] ring-1 ${
          wasRemoved
            ? "bg-red-500 ring-red-200"
            : "bg-[#ff6836] ring-orange-200"
        }`}
      />

      <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
        <span
          aria-hidden="true"
          className="flex size-12 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white"
          style={{ backgroundColor: getTeamColor(entry.team.id) }}
        >
          {getTeamInitials(entry.team.name)}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-lg font-bold text-[#19192f]">
              {entry.team.name}
            </h3>
            <span
              className={`rounded-full border px-2.5 py-1 text-xs font-bold ${
                wasRemoved
                  ? "border-red-200 bg-red-50 text-red-700"
                  : "border-orange-200 bg-orange-50 text-[#b94720]"
              }`}
            >
              {wasRemoved ? "Removed" : "Left"}
            </span>
            {entry.team.isDeleted && (
              <span className="rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-bold text-[#55556e]">
                Team deleted
              </span>
            )}
          </div>

          <p className="mt-1 line-clamp-2 text-sm leading-6 text-[#55556e]">
            {entry.team.description || "No team description was provided."}
          </p>

          <div className="mt-4 grid gap-3 border-t border-gray-100 pt-4 sm:grid-cols-[auto_1fr] sm:items-center">
            <span
              className={`w-fit rounded-md border px-2 py-0.5 font-mono text-[10px] ${getTeamRoleStyle(entry.previousRole)}`}
            >
              {entry.previousRole}
            </span>

            <p className="font-mono text-xs leading-5 text-[#55556e] sm:text-right">
              <time dateTime={entry.joinedAt}>
                {formatTeamDate(entry.joinedAt)}
              </time>
              <span className="px-2 text-gray-400" aria-hidden="true">
                →
              </span>
              <time dateTime={entry.endedAt}>
                {formatTeamDate(entry.endedAt)}
              </time>
            </p>
          </div>

          {wasRemoved && entry.endedBy && (
            <p className="mt-3 text-xs text-[#74748b]">
              Removed by <span className="font-bold">{entry.endedBy.username}</span>
            </p>
          )}
        </div>
      </div>
    </article>
  );
}

function TeamHistoryLoading() {
  return (
    <div className="mt-8 space-y-4" aria-label="Loading team history">
      {[1, 2, 3].map((item) => (
        <div
          key={item}
          className="h-40 animate-pulse rounded-xl border border-gray-200 bg-white p-5"
        >
          <div className="h-full max-w-2xl rounded-lg bg-gray-100" />
        </div>
      ))}
    </div>
  );
}

function TeamHistoryError({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry: () => void;
}) {
  return (
    <div className="mt-8 rounded-xl border border-gray-200 bg-white px-6 py-12 text-center">
      <History className="mx-auto text-gray-400" size={28} />
      <h2 className="mt-4 text-lg font-bold text-[#19192f]">
        Could not load team history
      </h2>
      <p className="mt-2 text-sm text-[#55556e]">
        {error instanceof Error
          ? error.message
          : "Check your connection and try again."}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-5 cursor-pointer rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-bold text-[#19192f] hover:bg-gray-50"
      >
        Try again
      </button>
    </div>
  );
}

function TeamHistoryEmpty() {
  return (
    <div className="mt-8 rounded-xl border border-gray-200 bg-white px-6 py-14 text-center">
      <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#fff2ed] text-[#c54c25]">
        <ShieldOff aria-hidden="true" size={22} />
      </span>
      <h2 className="mt-4 text-lg font-bold text-[#19192f]">
        No previous team memberships
      </h2>
      <p className="mt-2 text-sm text-[#55556e]">
        Teams you leave or are removed from will appear here.
      </p>
    </div>
  );
}
