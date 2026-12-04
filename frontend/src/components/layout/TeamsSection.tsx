import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import Divider from "../Divider";
import TeamSidebarItem from "./TeamSidebarItem";
import type { Team } from "../../types/team";
import type { Conversation } from "../../types/conversation";
import { getTeamColor, getTeamInitials } from "../../utils/teamDisplay";

type Props = {
  teams: Team[];
  conversations: Conversation[];
  isLoading?: boolean;
  hasError?: boolean;
  compact?: boolean;
  onNavigate?: () => void;
};

export default function TeamsSection({
  teams,
  conversations,
  isLoading = false,
  hasError = false,
  compact = false,
  onNavigate,
}: Props) {
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(true);
  const teamPathMatch = location.pathname.match(/^\/app\/teams\/([^/]+)/);
  const expandedTeamId = teamPathMatch
    ? decodeURIComponent(teamPathMatch[1])
    : null;
  const expandedOnly = compact ? "lg:hidden" : "";
  const showCompactTeams = compact && teams.length > 0;
  const showTeamRows = isOpen && (teams.length > 0 || isLoading || hasError);

  return (
    <section
      aria-label="My teams"
      data-empty={!showTeamRows}
      className={`peer/teams mt-6 ${showCompactTeams ? "lg:my-2" : expandedOnly}`}
    >
      {showCompactTeams && (
        <div className="hidden lg:block">
          <Divider className="mx-auto mb-2 max-w-7" />
          <div className="space-y-0.5">
            {teams.map((team) => (
              <Link
                key={team.id}
                to={`/app/teams/${team.id}`}
                aria-label={team.name}
                title={team.name}
                aria-current={expandedTeamId === team.id ? "true" : undefined}
                className="relative flex h-10 items-center justify-center rounded-lg hover:bg-ink-100
                  focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-700
                  before:absolute before:inset-y-2 before:-left-1.5 before:w-[3px] before:rounded-r-full
                  aria-[current=true]:bg-ink-100 aria-[current=true]:before:bg-brand-500"
              >
                <span
                  className="flex size-[22px] items-center justify-center rounded-md font-mono text-[10px] font-bold text-white"
                  style={{ backgroundColor: getTeamColor(team.id) }}
                >
                  {getTeamInitials(team.name)}
                </span>
              </Link>
            ))}
          </div>
          <Divider className="mx-auto mt-2 max-w-7" />
        </div>
      )}

      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className={`flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-left hover:bg-ink-100 ${showTeamRows ? "mb-2" : ""} ${expandedOnly}`}
      >
        <ChevronDown
          size={13}
          className={`text-ink-400 transition-transform ${
            isOpen ? "" : "-rotate-90"
          }`}
        />

        <span className="font-mono text-[10px] tracking-[0.18em] text-ink-500">
          TEAMS
        </span>
      </button>

      {showTeamRows && (
        <div className={`space-y-0.5 ${expandedOnly}`}>
          {isLoading && (
            <p className="px-3 py-2 text-xs text-ink-400">Loading teams...</p>
          )}

          {hasError && (
            <p className="px-3 py-2 text-xs text-red-600">
              Could not load teams.
            </p>
          )}

          {teams.map((team) => (
            <TeamSidebarItem
              key={team.id}
              team={team}
              unreadCount={conversations.find(
                (conversation) => conversation.type === "TEAM" && conversation.teamId === team.id,
              )?.unreadCount ?? 0}
              expanded={expandedTeamId === team.id}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      )}
    </section>
  );
}
