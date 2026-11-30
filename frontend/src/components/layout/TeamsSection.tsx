import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { useLocation } from "react-router-dom";
import TeamSidebarItem from "./TeamSidebarItem";
import type { Team } from "../../types/team";
import type { Conversation } from "../../types/conversation";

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

  return (
    <section className={`mt-6 ${compact ? "lg:hidden" : ""}`}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className="mb-2 flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-left hover:bg-gray-100"
      >
        <ChevronDown
          size={13}
          className={`text-gray-400 transition-transform ${
            isOpen ? "" : "-rotate-90"
          }`}
        />

        <span className="font-mono text-[10px] tracking-[0.18em] text-gray-500">
          TEAMS
        </span>
      </button>

      {isOpen && (
        <div className="space-y-0.5">
          {isLoading && (
            <p className="px-3 py-2 text-xs text-gray-400">Loading teams...</p>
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
