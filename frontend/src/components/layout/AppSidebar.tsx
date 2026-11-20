import { Link } from "react-router-dom";
import SidebarLink from "./SidebarLink";
import {
  CodeXml,
  Home,
  ListTodo,
  MessageSquare,
  Plus,
  Users,
  UsersRound,
} from "lucide-react";
import TeamsSection from "./TeamsSection";
import { useTeams } from "../../hooks/useTeams";
import AccountMenu from "../auth/AccountMenu";

export default function AppSidebar() {
  const { data: teams = [], isPending, isError } = useTeams();

  return (
    <aside className="flex min-h-screen w-60 shrink-0 flex-col border-r border-gray-200 bg-white">
      <div className=" py-2.5 px-4 border-gray-200 border-b flex gap-4 justify-between items-center">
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

          <span className="text-lg font-bold tracking-tight">TeamRoom</span>
        </Link>

        <Link
          to="/app/teams?create=true"
          aria-label="Create team"
          className="cursor-pointer rounded-lg p-2 hover:bg-gray-200"
        >
          <Plus size={16} />
        </Link>
      </div>

      <nav className="flex flex-col gap-y-1 p-2.5 text-gray-600">
        <SidebarLink to="/app" icon={Home} label="Home" end />
        <SidebarLink to="/app/tasks" icon={ListTodo} label="My tasks" />
        <SidebarLink to="/app/teams" icon={Users} label="Teams" end />
        <SidebarLink to="/app/messages" icon={MessageSquare} label="Messages" />
        <SidebarLink to="/app/people" icon={UsersRound} label="People" />
        <TeamsSection
          teams={teams}
          isLoading={isPending}
          hasError={isError}
        />
        <SidebarLink to="/app/developer" icon={CodeXml} label="Developer" />
      </nav>
      <AccountMenu />
    </aside>
  );
}
