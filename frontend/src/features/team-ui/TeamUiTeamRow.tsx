import { Link } from "react-router-dom";
import { teamUiPaths } from "./TeamUiPaths";
import type { TeamUiRole, TeamUiTeam } from "./TeamUiTypes";

const teamColors = [
  "bg-orange-600",
  "bg-sky-800",
  "bg-slate-600",
  "bg-teal-700",
  "bg-violet-700",
];

type TeamUiTeamRowProps = {
  index: number;
  team: TeamUiTeam;
};

export default function TeamUiTeamRow({
  index,
  team,
}: TeamUiTeamRowProps) {
  const memberLabel = team.memberCount === 1 ? "person" : "people";

  return (
    <Link
      className="group grid gap-5 border-b border-slate-200 py-8 outline-none transition-colors hover:bg-white/70 focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-inset sm:grid-cols-[3rem_5.5rem_minmax(0,1fr)] sm:items-center lg:grid-cols-[3rem_5.5rem_minmax(0,1fr)_auto] lg:py-10"
      to={teamUiPaths.overview(team.id)}
    >
      <span className="font-mono text-sm text-slate-500 sm:text-base">
        {String(index + 1).padStart(2, "0")}
      </span>

      <span
        aria-hidden="true"
        className={`flex size-18 items-center justify-center rounded-2xl text-xl font-bold text-white ${getTeamColor(team.id)}`}
      >
        {getTeamInitials(team.name)}
      </span>

      <span className="min-w-0">
        <span className="block truncate text-2xl font-bold tracking-tight text-slate-950 group-hover:text-orange-700 sm:text-3xl">
          {team.name}
        </span>
        <span className="mt-2 block line-clamp-2 text-sm leading-6 text-slate-600 sm:text-base">
          {team.description || "No description added yet."}
        </span>
      </span>

      <span className="flex items-center gap-4 sm:col-start-3 lg:col-start-auto lg:justify-end">
        <span className="whitespace-nowrap font-mono text-sm text-slate-600">
          {team.memberCount} {memberLabel}
        </span>
        <TeamUiRoleBadge role={team.role} />
      </span>
    </Link>
  );
}

type TeamUiRoleBadgeProps = {
  role: TeamUiRole;
};

function TeamUiRoleBadge({ role }: TeamUiRoleBadgeProps) {
  const roleStyle =
    role === "OWNER"
      ? "border-orange-300 text-orange-700"
      : role === "MANAGER"
        ? "border-sky-300 text-sky-800"
        : "border-slate-300 text-slate-600";

  return (
    <span
      className={`rounded-md border px-2.5 py-1 font-mono text-xs ${roleStyle}`}
    >
      {role}
    </span>
  );
}

function getTeamInitials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);

  if (words.length === 0) {
    return "?";
  }

  return words
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

function getTeamColor(teamId: string) {
  const colorIndex = [...teamId].reduce(
    (total, character) => total + character.charCodeAt(0),
    0,
  );

  return teamColors[colorIndex % teamColors.length];
}
