import { useLocation, useNavigate } from "react-router-dom";
import {
  BookOpen,
  CheckSquare,
  MessagesSquare,
  UsersRound,
} from "lucide-react";
import SidebarLink from "./SidebarLink";
import NotificationBadge from "./NotificationBadge";
import type { Team } from "../../types/team";
import { getTeamColor, getTeamInitials } from "../../utils/teamDisplay";
import { useCreateTeamConversation } from "../../hooks/useConversations";

type Props = {
  team: Team;
  unreadCount: number;
  expanded: boolean;
  onNavigate?: () => void;
};

export default function TeamSidebarItem({ team, unreadCount, expanded, onNavigate }: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const createTeamConversation = useCreateTeamConversation();
  const basePath = `/app/teams/${team.id}`;
  const teamChatActive = location.pathname === `${basePath}/chat`;
  const color = getTeamColor(team.id);

  function handleClick() {
    if (!expanded) {
      navigate(basePath);
      onNavigate?.();
    }
  }

  function handleTeamChatClick() {
    createTeamConversation.mutate(
      {
        teamId: team.id,
      },
      {
        onSuccess: () => {
          navigate(`${basePath}/chat`);
          onNavigate?.();
        },
      },
    );
  }

  const initials = getTeamInitials(team.name);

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
          style={{ backgroundColor: color }}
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

          <button
            type="button"
            onClick={handleTeamChatClick}
            disabled={createTeamConversation.isPending}
            aria-current={teamChatActive ? "page" : undefined}
            className={`relative flex h-9 w-full items-center gap-3 rounded-lg pr-3 pl-11 text-sm transition-colors hover:bg-gray-100 hover:text-gray-800 disabled:cursor-not-allowed disabled:opacity-50 ${
              teamChatActive
                ? "bg-gray-100 font-bold text-[#19192f]"
                : "text-[#55556e]"
            }`}
          >
            {teamChatActive && (
              <span className="absolute -left-2 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-full bg-[#ff6836]" />
            )}
            <MessagesSquare
              size={15}
              strokeWidth={1.8}
              aria-hidden="true"
            />

            <span className="min-w-0 flex-1 truncate text-left">
              {createTeamConversation.isPending
                ? "Opening chat..."
                : "Team chat"}
            </span>
            <NotificationBadge count={unreadCount} label="unread team messages" />
          </button>
          {createTeamConversation.isError && (
            <p
              role="alert"
              className="px-3 pl-11 text-xs text-red-600"
            >
              {createTeamConversation.error.message}
            </p>
          )}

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
