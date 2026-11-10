import { NavLink, matchPath, useLocation } from "react-router-dom";
import { teamUiPaths } from "./TeamUiPaths";
import { useTeamUiTeamsQuery } from "./TeamUiQueries";

export default function TeamUiTeamNavigation() {
  const location = useLocation();
  const teamsQuery = useTeamUiTeamsQuery();
  const routeMatch = matchPath("/teams/:teamId/*", location.pathname);
  const activeTeamId = routeMatch?.params.teamId;

  return (
    <aside className="w-full border-b border-slate-200 bg-white px-5 py-6 lg:min-h-screen lg:w-66 lg:border-r lg:border-b-0">
      <div className="mb-4 flex items-center justify-between">
        <NavLink
          className="text-xs font-medium tracking-[0.2em] text-slate-500 uppercase outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-4"
          to={teamUiPaths.teams}
        >
          Teams
        </NavLink>
      </div>

      {teamsQuery.isPending && (
        <p className="text-sm text-slate-500">Loading teams…</p>
      )}

      {teamsQuery.isError && (
        <p className="text-sm text-red-700">Teams could not be loaded.</p>
      )}

      {teamsQuery.data?.length === 0 && (
        <p className="text-sm leading-6 text-slate-500">
          Your teams will appear here.
        </p>
      )}

      <div className="space-y-3">
        {teamsQuery.data?.map((team) => {
          const isActive = team.id === activeTeamId;

          return (
            <div key={team.id}>
              <NavLink
                className={({ isActive: isTeamLinkActive }) =>
                  [
                    "flex items-center gap-3 rounded-md px-2 py-2 text-sm font-semibold outline-none transition-colors",
                    "focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2",
                    isTeamLinkActive
                      ? "text-slate-950"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-950",
                  ].join(" ")
                }
                to={teamUiPaths.overview(team.id)}
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-xs font-bold text-white">
                  {team.name.charAt(0).toUpperCase()}
                </span>
                <span className="truncate">{team.name}</span>
              </NavLink>

              {isActive && (
                <nav
                  aria-label={`${team.name} navigation`}
                  className="mt-1 space-y-1 pl-11"
                >
                  <TeamUiNavigationLink
                    end
                    label="Overview"
                    to={teamUiPaths.overview(team.id)}
                  />
                  <TeamUiNavigationLink
                    label="Members"
                    to={teamUiPaths.members(team.id)}
                  />
                </nav>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}

type TeamUiNavigationLinkProps = {
  end?: boolean;
  label: string;
  to: string;
};

function TeamUiNavigationLink({
  end = false,
  label,
  to,
}: TeamUiNavigationLinkProps) {
  return (
    <NavLink
      className={({ isActive }) =>
        [
          "relative block rounded-md px-3 py-2 text-sm outline-none transition-colors",
          "focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2",
          isActive
            ? "bg-slate-100 font-semibold text-slate-950 before:absolute before:top-2 before:bottom-2 before:-left-11 before:w-1 before:rounded-r-full before:bg-orange-500"
            : "text-slate-600 hover:bg-slate-50 hover:text-slate-950",
        ].join(" ")
      }
      end={end}
      to={to}
    >
      {label}
    </NavLink>
  );
}
