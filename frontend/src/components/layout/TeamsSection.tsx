import { useState } from "react";
import { ChevronDown } from "lucide-react";
import TeamSidebarItem from "./TeamSidebarItem";

type Team = {
  id: string;
  name: string;
  color: string;
};

type Props = {
  teams: Team[];
};

export default function TeamsSection({ teams }: Props) {
  const [isOpen, setIsOpen] = useState(true);
  const [expandedTeamId, setExpandedTeamId] = useState<string | null>(null);

  function toggleTeam(teamId: string) {
    setExpandedTeamId((current) => (current === teamId ? null : teamId));
  }

  return (
    <section className="mt-6">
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
          {teams.map((team) => (
            <TeamSidebarItem
              key={team.id}
              team={team}
              expanded={expandedTeamId === team.id}
              onToggle={() => toggleTeam(team.id)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
