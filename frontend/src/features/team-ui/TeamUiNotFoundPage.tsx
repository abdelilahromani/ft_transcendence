import { Link } from "react-router-dom";
import { teamUiPaths } from "./TeamUiPaths";

export default function TeamUiNotFoundPage() {
  return (
    <section className="border-b border-slate-200 py-12">
      <p className="font-mono text-xs tracking-[0.16em] text-orange-700 uppercase">
        Unknown team page
      </p>
      <h1 className="mt-3 text-3xl font-bold text-slate-950">
        This page does not exist
      </h1>
      <p className="mt-3 max-w-xl leading-7 text-slate-600">
        Check the address or return to your teams.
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
