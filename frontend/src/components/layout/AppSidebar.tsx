import { Link } from "react-router-dom";
import SidebarLink from "./SidebarLink";
import {
  CodeXml,
  Home,
  Inbox,
  ListTodo,
  MessageSquare,
  Plus,
  Users,
  UsersRound,
} from "lucide-react";
import TeamsSection from "./TeamsSection";
import { useTeams } from "../../hooks/useTeams";
import AccountMenu from "../auth/AccountMenu";
import { useMyTeamInvitations } from "../../hooks/useTeamInvitations";

export default function AppSidebar() {
  const { data: teams = [], isPending, isError } = useTeams();
  const { data: invitations = [] } = useMyTeamInvitations();
  const pendingInvitationCount = invitations.filter(
    (invitation) => invitation.status === "PENDING",
  ).length;

  return (
    <aside className="flex min-h-screen w-16 shrink-0 flex-col border-r border-gray-200 bg-white sm:w-60">
      <div className="flex items-center justify-center gap-4 border-b border-gray-200 px-2 py-2.5 sm:justify-between sm:px-4">
        <Link to="/" className="flex items-center gap-3">
          <div className="relative h-7 w-7 shrink-0">
            <svg
              width="100%"
              height="100%"
              viewBox="0 0 32 32"
              aria-hidden="true"
            >
              <rect
                x="10"
                y="10"
                width="12"
                height="12"
                rx="3"
                fill="#FF6B35"
              ></rect>
              <circle cx="16" cy="4.5" r="3" fill="currentColor"></circle>
              <circle cx="27.5" cy="16" r="3" fill="currentColor"></circle>
              <circle cx="16" cy="27.5" r="3" fill="currentColor"></circle>
              <circle cx="4.5" cy="16" r="3" fill="#FFD23F"></circle>
            </svg>
          </div>

          <span className="hidden text-lg font-bold tracking-tight sm:inline">TeamRoom</span>
        </Link>

        <Link
          to="/app/teams?create=true"
          aria-label="Create team"
          className="hidden cursor-pointer rounded-lg p-2 hover:bg-gray-200 sm:block"
        >
          <Plus size={16} />
        </Link>
      </div>

      <nav className="flex flex-col items-center gap-y-1 p-2.5 text-gray-600 sm:items-stretch">
        <SidebarLink to="/app" icon={Home} label="Home" end />
        <SidebarLink to="/app/tasks" icon={ListTodo} label="My tasks" />
        <SidebarLink to="/app/teams" icon={Users} label="Teams" end />
        <SidebarLink
          to="/app/invitations"
          icon={Inbox}
          label="Invitations"
          badge={pendingInvitationCount}
        />
        <SidebarLink to="/app/messages" icon={MessageSquare} label="Messages" />
        <SidebarLink to="/app/people" icon={UsersRound} label="People" />
        <div className="hidden sm:block">
          <TeamsSection
            teams={teams}
            isLoading={isPending}
            hasError={isError}
          />
        </div>
        <SidebarLink to="/app/developer" icon={CodeXml} label="Developer" />
      </nav>
      <AccountMenu />
    </aside>
  );
}
