type TeamUiTeamListErrorProps = {
  message: string;
  onRetry: () => void;
};

export function TeamUiTeamListLoading() {
  return (
    <div aria-label="Loading teams" className="divide-y divide-slate-200">
      {[0, 1, 2].map((row) => (
        <div
          className="grid gap-5 py-8 sm:grid-cols-[3rem_5.5rem_minmax(0,1fr)] sm:items-center lg:grid-cols-[3rem_5.5rem_minmax(0,1fr)_10rem] lg:py-10"
          key={row}
        >
          <span className="h-4 w-6 rounded bg-slate-200" />
          <span className="size-18 rounded-2xl bg-slate-200" />
          <span>
            <span className="block h-7 w-44 max-w-full rounded bg-slate-200" />
            <span className="mt-3 block h-4 w-72 max-w-full rounded bg-slate-200" />
          </span>
          <span className="h-6 w-28 rounded bg-slate-200" />
        </div>
      ))}
    </div>
  );
}

export function TeamUiTeamListEmpty() {
  return (
    <div className="border-b border-slate-200 py-16">
      <h2 className="text-xl font-semibold text-slate-950">No teams yet</h2>
      <p className="mt-2 max-w-lg leading-7 text-slate-600">
        Create a team to start organising members, tasks and conversations.
      </p>
    </div>
  );
}

export function TeamUiTeamListError({
  message,
  onRetry,
}: TeamUiTeamListErrorProps) {
  return (
    <div className="border-b border-slate-200 py-16">
      <h2 className="text-xl font-semibold text-slate-950">
        Teams could not be loaded
      </h2>
      <p className="mt-2 max-w-lg leading-7 text-slate-600">{message}</p>
      <button
        className="mt-6 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-950 outline-none hover:border-slate-400 focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
        onClick={onRetry}
        type="button"
      >
        Try again
      </button>
    </div>
  );
}
