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
      <header className="border-b border-ink-200 pb-8">
        <p className="font-mono text-xs uppercase tracking-[0.16em] text-ink-500">
          Past memberships
        </p>
        <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-4xl font-bold tracking-tight text-ink-900">
              Team history
            </h1>
            <p className="mt-3 max-w-2xl text-base leading-7 text-ink-600">
              Teams you left or were removed from. These records are read-only
              and do not restore team access.
            </p>
          </div>

          {!historyQuery.isPending && !historyQuery.isError && (
            <span className="w-fit rounded-full border border-ink-200 bg-white px-3 py-1.5 font-mono text-xs text-ink-600">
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
                className="text-xl font-bold text-ink-900"
              >
                Previous team periods
              </h2>
              <p className="mt-1 text-sm text-ink-600">
                Most recently ended membership first.
              </p>
            </div>
            <span className="hidden font-mono text-[10px] uppercase tracking-[0.16em] text-ink-500 sm:block">
              Read only
            </span>
          </div>

          <div className="relative mt-6 ml-3 space-y-4 border-l border-ink-300 pl-7">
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
    <article className="relative rounded-xl border border-ink-200 bg-white p-5 shadow-[0_8px_24px_color-mix(in_srgb,var(--color-ink-900)_4%,transparent)] sm:p-6">
      <span
        aria-hidden="true"
        className={`absolute -left-[2.15rem] top-7 size-3 rounded-full border-[3px] border-ink-50 ring-1 ${
          wasRemoved
            ? "bg-red-500 ring-red-200"
            : "bg-brand-500 ring-brand-200"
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
            <h3 className="truncate text-lg font-bold text-ink-900">
              {entry.team.name}
            </h3>
            <span
              className={`rounded-full border px-2.5 py-1 text-xs font-bold ${
                wasRemoved
                  ? "border-red-200 bg-red-50 text-red-700"
                  : "border-brand-200 bg-brand-50 text-brand-700"
              }`}
            >
              {wasRemoved ? "Removed" : "Left"}
            </span>
            {entry.team.isDeleted && (
              <span className="rounded-full border border-ink-200 bg-ink-50 px-2.5 py-1 text-xs font-bold text-ink-600">
                Team deleted
              </span>
            )}
          </div>

          <p className="mt-1 line-clamp-2 text-sm leading-6 text-ink-600">
            {entry.team.description || "No team description was provided."}
          </p>

          <div className="mt-4 grid gap-3 border-t border-ink-100 pt-4 sm:grid-cols-[auto_1fr] sm:items-center">
            <span
              className={`w-fit rounded-md border px-2 py-0.5 font-mono text-[10px] ${getTeamRoleStyle(entry.previousRole)}`}
            >
              {entry.previousRole}
            </span>

            <p className="font-mono text-xs leading-5 text-ink-600 sm:text-right">
              <time dateTime={entry.joinedAt}>
                {formatTeamDate(entry.joinedAt)}
              </time>
              <span className="px-2 text-ink-400" aria-hidden="true">
                →
              </span>
              <time dateTime={entry.endedAt}>
                {formatTeamDate(entry.endedAt)}
              </time>
            </p>
          </div>

          {wasRemoved && entry.endedBy && (
            <p className="mt-3 text-xs text-ink-500">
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
          className="h-40 motion-safe:animate-pulse rounded-xl border border-ink-200 bg-white p-5"
        >
          <div className="h-full max-w-2xl rounded-lg bg-ink-100" />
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
    <div className="mt-8 rounded-xl border border-ink-200 bg-white px-6 py-12 text-center">
      <History className="mx-auto text-ink-400" size={28} />
      <h2 className="mt-4 text-lg font-bold text-ink-900">
        Could not load team history
      </h2>
      <p className="mt-2 text-sm text-ink-600">
        {error instanceof Error
          ? error.message
          : "Check your connection and try again."}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-5 cursor-pointer rounded-lg border border-ink-300 bg-white px-4 py-2 text-sm font-bold text-ink-900 hover:bg-ink-50"
      >
        Try again
      </button>
    </div>
  );
}

function TeamHistoryEmpty() {
  return (
    <div className="mt-8 rounded-xl border border-ink-200 bg-white px-6 py-14 text-center">
      <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-brand-50 text-brand-700">
        <ShieldOff aria-hidden="true" size={22} />
      </span>
      <h2 className="mt-4 text-lg font-bold text-ink-900">
        No previous team memberships
      </h2>
      <p className="mt-2 text-sm text-ink-600">
        Teams you leave or are removed from will appear here.
      </p>
    </div>
  );
}
