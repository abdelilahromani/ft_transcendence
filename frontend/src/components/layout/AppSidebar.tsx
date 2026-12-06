import { useState } from "react";
import { Link } from "react-router-dom";
import SidebarLink from "./SidebarLink";
import {
  Bell,
  ChevronDown,
  CodeXml,
  Home,
  History,
  Inbox,
  ListTodo,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  ShieldCheck,
  Users,
  UsersRound,
  X,
} from "lucide-react";
import TeamsSection from "./TeamsSection";
import { useTeams } from "../../hooks/useTeams";
import AccountMenu from "../auth/AccountMenu";
import { useMyTeamInvitations } from "../../hooks/useTeamInvitations";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { useConversations } from "../../hooks/useConversations";
import { useNotifications } from "../../hooks/useNotification";
import {
  useAdminAccessRequests,
  useSynchronizeAdminAccessPermissions,
} from "../../hooks/useAdminAccessRequests";
import { getGlobalPermissions } from "../../utils/globalPermissions";

type AppSidebarProps = {
  mobileOpen: boolean;
  onCloseMobile: () => void;
  desktopCollapsed: boolean;
  onToggleDesktop: () => void;
};

export default function AppSidebar({
  mobileOpen,
  onCloseMobile,
  desktopCollapsed,
  onToggleDesktop,
}: AppSidebarProps) {
  const [manageOpen, setManageOpen] = useState(true);
  const { data: currentUser } = useCurrentUser();
  useSynchronizeAdminAccessPermissions(currentUser);
  const { data: teams = [], isPending, isError } = useTeams();
  const { data: invitations = [] } = useMyTeamInvitations();
  const { data: conversations = [] } = useConversations();
  const { data: notificationData } = useNotifications();
  const unreadMessageCount = conversations.reduce(
    (count, conversation) => count + (conversation.unreadCount ?? 0),
    0,
  );
  const pendingInvitationCount = invitations.filter(
    (invitation) => invitation.status === "PENDING",
  ).length;
  const globalPermissions = getGlobalPermissions(currentUser?.globalRole);
  const { data: pendingAdminRequests } = useAdminAccessRequests(
    { status: "PENDING", page: 1, limit: 1 },
    globalPermissions.canReviewAdminAccessRequests,
  );

  return (
    <aside
      id="app-sidebar"
      aria-label="App navigation"
      className={`fixed left-0 top-0 z-50 flex h-dvh w-72 max-w-[85vw] shrink-0 flex-col border-r border-ink-200 bg-white shadow-xl transition-[transform,width] duration-200 motion-reduce:transition-none motion-reduce:duration-0 lg:sticky lg:top-0 lg:z-20 lg:max-w-none lg:translate-x-0 lg:shadow-none ${
        mobileOpen
          ? "visible translate-x-0"
          : "invisible -translate-x-full lg:visible"
      } ${desktopCollapsed ? "lg:w-16" : "lg:w-60"}`}
      onClickCapture={(event) => {
        if (
          mobileOpen &&
          event.target instanceof Element &&
          event.target.closest("a")
        ) {
          onCloseMobile();
        }
      }}
    >
      <div className={`flex items-center justify-between gap-1 border-b border-ink-200 px-3 py-2.5 ${desktopCollapsed ? "lg:flex-col lg:px-1 lg:py-2" : ""}`}>
        <Link to="/app" className="flex items-center gap-3">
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
                className="fill-brand-500"
              ></rect>
              <circle cx="16" cy="4.5" r="3" fill="currentColor"></circle>
              <circle cx="27.5" cy="16" r="3" fill="currentColor"></circle>
              <circle cx="16" cy="27.5" r="3" fill="currentColor"></circle>
              <circle cx="4.5" cy="16" r="3" className="fill-gold-400"></circle>
            </svg>
          </div>

          <span className={`text-lg font-bold tracking-tight ${desktopCollapsed ? "lg:hidden" : ""}`}>
            TeamRoom
          </span>
        </Link>

        <div className="flex items-center">
          {globalPermissions.canCreateTeams && (
            <Link
              to="/app/teams?create=true"
              aria-label="Create team"
              title="Create team"
              className={`cursor-pointer rounded-lg p-2 hover:bg-ink-200 ${desktopCollapsed ? "lg:hidden" : ""}`}
            >
              <Plus size={16} aria-hidden="true" />
            </Link>
          )}
          <button
            type="button"
            aria-label="Close navigation"
            onClick={onCloseMobile}
            className="rounded-lg p-2 hover:bg-ink-100 lg:hidden"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
          {!desktopCollapsed && (
            <button
              type="button"
              aria-label="Collapse sidebar"
              aria-expanded={true}
              onClick={onToggleDesktop}
              title="Collapse sidebar"
              className="hidden rounded-lg p-2 hover:bg-ink-100 lg:inline-flex"
            >
              <PanelLeftClose className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <nav className="flex min-h-0 min-w-0 flex-1 flex-col gap-y-1 overflow-x-hidden overflow-y-auto p-2.5 text-ink-600">
        <SidebarLink to="/app" icon={Home} label="Home" end compact={desktopCollapsed} />
        <SidebarLink to="/app/tasks" icon={ListTodo} label="My tasks" compact={desktopCollapsed} />
        <SidebarLink to="/app/teams" icon={Users} label="Teams" end compact={desktopCollapsed} />
        <SidebarLink
          to="/app/team-history"
          icon={History}
          label="Team history"
          compact={desktopCollapsed}
        />
        <SidebarLink
          to="/app/invitations"
          icon={Inbox}
          label="Invitations"
          badge={pendingInvitationCount}
          badgeLabel="pending team invitations"
          compact={desktopCollapsed}
        />
        <SidebarLink
          to="/app/notifications"
          icon={Bell}
          label="Notifications"
          badge={notificationData?.unreadCount}
          badgeLabel="unread notifications"
          compact={desktopCollapsed}
        />
        <SidebarLink
          to="/app/messages"
          icon={MessageSquare}
          label="Messages"
          badge={unreadMessageCount}
          badgeLabel="unread messages"
          compact={desktopCollapsed}
        />
        <SidebarLink
          to="/app/people"
          icon={UsersRound}
          label="People"
          compact={desktopCollapsed}
        />
        <TeamsSection
          teams={teams}
          conversations={conversations}
          isLoading={isPending}
          hasError={isError}
          compact={desktopCollapsed}
          onNavigate={onCloseMobile}
        />
        <section className={`mt-6 peer-data-[empty=true]/teams:mt-0 ${desktopCollapsed ? "lg:mt-0" : ""}`}>
          <button
            type="button"
            aria-expanded={manageOpen}
            aria-controls="sidebar-manage-links"
            onClick={() => setManageOpen((open) => !open)}
            className={`mb-2 flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-left hover:bg-ink-100 ${desktopCollapsed ? "lg:hidden" : ""}`}
          >
            <ChevronDown
              size={13}
              aria-hidden="true"
              className={`text-ink-400 transition-transform ${manageOpen ? "" : "-rotate-90"}`}
            />
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-500">
              Manage
            </span>
          </button>
          <div
            id="sidebar-manage-links"
            className={`space-y-1 ${manageOpen ? "" : desktopCollapsed ? "hidden lg:block" : "hidden"}`}
          >
            {globalPermissions.canAccessAdminConsole && (
              <SidebarLink
                to="/app/admin"
                icon={ShieldCheck}
                label="Administration"
                badge={
                  globalPermissions.canReviewAdminAccessRequests
                    ? pendingAdminRequests?.pagination.total
                    : undefined
                }
                badgeLabel="pending Admin access requests"
                compact={desktopCollapsed}
              />
            )}
            <SidebarLink
              to="/app/developer"
              icon={CodeXml}
              label="Developer"
              compact={desktopCollapsed}
            />
          </div>
        </section>
      </nav>
      {desktopCollapsed && (
        <div className="hidden justify-center border-t border-ink-200 p-2 lg:flex">
          <button
            type="button"
            aria-label="Expand sidebar"
            aria-expanded={false}
            onClick={onToggleDesktop}
            title="Expand sidebar"
            className="rounded-lg p-2 hover:bg-ink-100"
          >
            <PanelLeftOpen className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
      <AccountMenu compact={desktopCollapsed} onNavigate={onCloseMobile} />
    </aside>
  );
}
