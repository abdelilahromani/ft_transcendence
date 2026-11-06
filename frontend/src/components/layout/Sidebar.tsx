import { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  Avatar,
  GlobalRoleBadge,
  IconButton,
  SectionLabel,
  TeamMark,
} from "../ui";
import NavIcon, { type NavIconName } from "./NavIcon";
import type { AppShellTeam, AppShellUser } from "./types";

type SidebarProps = {
  user: AppShellUser;
  teams: AppShellTeam[];
  collapsed?: boolean;
  mobile?: boolean;
  className?: string;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
  onSignOut?: () => void;
};

const mainNavigation: { label: string; to: string; icon: NavIconName; end?: boolean }[] = [
  { label: "Home", to: "/", icon: "home", end: true },
  { label: "Teams", to: "/teams", icon: "teams" },
  { label: "My tasks", to: "/tasks", icon: "tasks" },
  { label: "Messages", to: "/messages", icon: "messages" },
  { label: "People", to: "/people", icon: "people" },
];

type NavigationLinkProps = {
  label: string;
  to: string;
  icon: NavIconName;
  collapsed: boolean;
  end?: boolean;
  onNavigate?: () => void;
};

function NavigationLink({
  label,
  to,
  icon,
  collapsed,
  end,
  onNavigate,
}: NavigationLinkProps) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onNavigate}
      title={collapsed ? label : undefined}
      className={({ isActive }) =>
        `flex h-10 items-center rounded-md text-sm font-medium transition-colors ${
          collapsed ? "justify-center px-2" : "gap-3 px-3"
        } ${
          isActive
            ? "bg-white/10 text-white"
            : "text-slate-300 hover:bg-white/5 hover:text-white"
        }`
      }
    >
      <NavIcon name={icon} className="h-[18px] w-[18px] shrink-0" />
      <span className={collapsed ? "sr-only" : "truncate"}>{label}</span>
    </NavLink>
  );
}

export default function Sidebar({
  user,
  teams,
  collapsed = false,
  mobile = false,
  className = "",
  onToggleCollapse,
  onNavigate,
  onSignOut,
}: SidebarProps) {
  const location = useLocation();
  const activeTeam = teams.find((team) =>
    location.pathname.startsWith(`/teams/${team.id}`),
  );
  const [expandedTeams, setExpandedTeams] = useState<Set<string>>(
    () => new Set(activeTeam ? [activeTeam.id] : []),
  );
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const canManage =
    user.globalRole === "ADMIN" || user.globalRole === "MODERATOR";

  function toggleTeam(teamId: string) {
    setExpandedTeams((current) => {
      const next = new Set(current);
      if (next.has(teamId)) next.delete(teamId);
      else next.add(teamId);
      return next;
    });
  }

  function handleNavigate() {
    setUserMenuOpen(false);
    onNavigate?.();
  }

  return (
    <aside
      className={`flex h-full flex-col border-r border-shell-border bg-shell text-white transition-[width] duration-200 ${
        collapsed && !mobile ? "w-20" : "w-[var(--tr-sidebar-width)]"
      } ${className}`}
      aria-label="Main sidebar"
    >
      <div
        className={`flex h-[var(--tr-header-height)] shrink-0 items-center border-b border-shell-border ${
          collapsed && !mobile ? "justify-center px-3" : "justify-between px-4"
        }`}
      >
        <NavLink
          to="/"
          onClick={handleNavigate}
          className="flex items-center gap-3"
          aria-label="TeamRoom home"
        >
          <TeamMark onDark size="md" />
          {(!collapsed || mobile) && (
            <span className="text-base font-bold tracking-tight">TeamRoom</span>
          )}
        </NavLink>

        {!mobile && !collapsed && onToggleCollapse && (
          <IconButton
            aria-label="Collapse sidebar"
            size="sm"
            className="text-slate-300 hover:bg-white/10 hover:text-white"
            onClick={onToggleCollapse}
          >
            <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="m12 5-5 5 5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </IconButton>
        )}
      </div>

      {collapsed && !mobile && onToggleCollapse && (
        <button
          type="button"
          className="mx-auto mt-3 flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white"
          onClick={onToggleCollapse}
          aria-label="Expand sidebar"
        >
          <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="m8 5 5 5-5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
        <nav className="space-y-1" aria-label="Primary navigation">
          {mainNavigation.map((item) => (
            <NavigationLink
              key={item.to}
              {...item}
              collapsed={collapsed && !mobile}
              onNavigate={handleNavigate}
            />
          ))}
        </nav>

        <div className="mt-7">
          {(!collapsed || mobile) && (
            <SectionLabel className="mb-2 px-3 text-slate-500">Your teams</SectionLabel>
          )}

          <div className="space-y-1">
            {teams.map((team) => {
              const expanded = expandedTeams.has(team.id);
              const teamIsActive = location.pathname.startsWith(`/teams/${team.id}`);

              if (collapsed && !mobile) {
                return (
                  <NavLink
                    key={team.id}
                    to={`/teams/${team.id}`}
                    onClick={handleNavigate}
                    title={team.name}
                    className={`mx-auto flex h-10 w-10 items-center justify-center rounded-md text-xs font-bold ${
                      teamIsActive
                        ? "bg-white/10 text-white"
                        : "text-slate-300 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    <span
                      className="flex h-6 w-6 items-center justify-center rounded-md text-[10px] text-white"
                      style={{ backgroundColor: team.colour ?? "var(--tr-color-brand)" }}
                    >
                      {team.name.charAt(0).toUpperCase()}
                    </span>
                  </NavLink>
                );
              }

              return (
                <div key={team.id}>
                  <div
                    className={`flex items-center rounded-md pr-1 ${
                      teamIsActive ? "bg-white/8" : "hover:bg-white/5"
                    }`}
                  >
                    <NavLink
                      to={`/teams/${team.id}`}
                      onClick={() => {
                        setExpandedTeams((current) => new Set(current).add(team.id));
                        handleNavigate();
                      }}
                      className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2 text-sm text-slate-200"
                    >
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: team.colour ?? "var(--tr-color-brand)" }}
                      />
                      <span className="truncate">{team.name}</span>
                    </NavLink>
                    <button
                      type="button"
                      className="flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-white/10 hover:text-white"
                      onClick={() => toggleTeam(team.id)}
                      aria-label={`${expanded ? "Collapse" : "Expand"} ${team.name}`}
                      aria-expanded={expanded}
                    >
                      <svg
                        className={`h-3.5 w-3.5 transition-transform ${
                          expanded ? "rotate-90" : ""
                        }`}
                        viewBox="0 0 16 16"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path d="m6 3 5 5-5 5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </button>
                  </div>

                  {expanded && (
                    <div className="ml-[1.05rem] mt-1 space-y-1 border-l border-shell-border pl-4">
                      <NavigationLink
                        label="Overview"
                        to={`/teams/${team.id}`}
                        icon="overview"
                        end
                        collapsed={false}
                        onNavigate={handleNavigate}
                      />
                      <NavigationLink
                        label="Members"
                        to={`/teams/${team.id}/members`}
                        icon="members"
                        collapsed={false}
                        onNavigate={handleNavigate}
                      />
                    </div>
                  )}
                </div>
              );
            })}

            {teams.length === 0 && (!collapsed || mobile) && (
              <p className="px-3 py-2 text-xs leading-5 text-slate-500">
                Your teams will appear here.
              </p>
            )}
          </div>
        </div>

        <div className="mt-7">
          {(!collapsed || mobile) && (
            <SectionLabel className="mb-2 px-3 text-slate-500">Manage</SectionLabel>
          )}
          <nav className="space-y-1" aria-label="Management navigation">
            <NavigationLink
              label="Developer"
              to="/docs/api"
              icon="developer"
              collapsed={collapsed && !mobile}
              onNavigate={handleNavigate}
            />
            {canManage && (
              <NavigationLink
                label="Admin"
                to="/admin"
                icon="admin"
                collapsed={collapsed && !mobile}
                onNavigate={handleNavigate}
              />
            )}
          </nav>
        </div>
      </div>

      <div className="relative shrink-0 border-t border-shell-border p-3">
        {(!collapsed || mobile) && (
          <div className="mb-3 flex items-center gap-3 px-2 text-[11px] text-slate-500">
            <NavLink to="/privacy" onClick={handleNavigate} className="hover:text-slate-200">
              Privacy
            </NavLink>
            <span aria-hidden="true">·</span>
            <NavLink to="/terms" onClick={handleNavigate} className="hover:text-slate-200">
              Terms
            </NavLink>
          </div>
        )}

        {userMenuOpen && (
          <div
            className={`absolute bottom-[4.75rem] z-10 rounded-lg border border-border bg-surface p-2 text-ink shadow-dialog ${
              collapsed && !mobile ? "left-3 w-56" : "left-3 right-3"
            }`}
          >
            <div className="border-b border-border px-2 pb-2 pt-1">
              <p className="truncate text-sm font-semibold">{user.username}</p>
              {user.email && <p className="truncate text-xs text-muted">{user.email}</p>}
              <GlobalRoleBadge role={user.globalRole} className="mt-2" />
            </div>
            <NavLink
              to="/profile"
              onClick={handleNavigate}
              className="mt-1 flex items-center gap-2 rounded-md px-2 py-2 text-sm text-muted hover:bg-surface-muted hover:text-ink"
            >
              <NavIcon name="profile" className="h-4 w-4" />
              Profile
            </NavLink>
            {onSignOut && (
              <button
                type="button"
                className="flex w-full items-center rounded-md px-2 py-2 text-left text-sm text-danger hover:bg-danger-soft"
                onClick={onSignOut}
              >
                Sign out
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          className={`flex w-full items-center rounded-md text-left hover:bg-white/5 ${
            collapsed && !mobile ? "justify-center p-2" : "gap-3 p-2"
          }`}
          onClick={() => setUserMenuOpen((open) => !open)}
          aria-label="Open user menu"
          aria-expanded={userMenuOpen}
        >
          <Avatar name={user.username} src={user.avatarUrl} size="md" />
          {(!collapsed || mobile) && (
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-white">
                {user.username}
              </span>
              <span className="block truncate text-xs text-slate-500">
                {user.globalRole.toLowerCase()}
              </span>
            </span>
          )}
        </button>
      </div>
    </aside>
  );
}
