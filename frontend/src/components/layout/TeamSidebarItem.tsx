import { useNavigate } from "react-router-dom";
import {
  BookOpen,
  CheckSquare,
  MessagesSquare,
  UsersRound,
} from "lucide-react";
import SidebarLink from "./SidebarLink";

type Team = {
  id: string;
  name: string;
  color: string;
};

type Props = {
  team: Team;
  expanded: boolean;
  onToggle: () => void;
};

export default function TeamSidebarItem({ team, expanded, onToggle }: Props) {
  const navigate = useNavigate();
  const basePath = `/app/teams/${team.id}`;

  function handleClick() {
    onToggle();

    if (!expanded) {
      navigate(basePath);
    }
  }

  const initials = team.name
    .split(" ")
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div>
      <button
        type="button"
        onClick={handleClick}
        aria-expanded={expanded}
        className={`flex w-full cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-gray-100 ${
          expanded ? "font-bold text-[#19192f]" : "font-normal text-[#55556e]"
        }`}
      >
        <span
          className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-md text-[10px] font-bold text-white"
          style={{ backgroundColor: team.color }}
        >
          {initials}
        </span>

        <span className="min-w-0 flex-1 truncate">{team.name}</span>
      </button>

      {expanded && (
        <div className="mt-1 space-y-0.5">
          <SidebarLink
            to={basePath}
            icon={BookOpen}
            label="Overview"
            end
            nested
          />

          <SidebarLink
            to={`${basePath}/tasks`}
            icon={CheckSquare}
            label="Tasks"
            nested
          />

          <SidebarLink
            to={`${basePath}/chat`}
            icon={MessagesSquare}
            label="Team chat"
            nested
          />

          <SidebarLink
            to={`${basePath}/members`}
            icon={UsersRound}
            label="Members"
            nested
          />
        </div>
      )}
    </div>
  );
}
