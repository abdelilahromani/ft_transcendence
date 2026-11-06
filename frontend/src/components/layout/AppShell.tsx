import { useEffect, useState, type ReactNode } from "react";
import { Outlet } from "react-router-dom";
import { IconButton, TeamMark } from "../ui";
import Sidebar from "./Sidebar";
import type { AppShellTeam, AppShellUser } from "./types";

type AppShellProps = {
  user: AppShellUser;
  teams?: AppShellTeam[];
  children?: ReactNode;
  onSignOut?: () => void;
};

export default function AppShell({
  user,
  teams = [],
  children,
  onSignOut,
}: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setMobileOpen(false);
    }

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileOpen]);

  return (
    <div className="min-h-screen bg-page text-ink">
      <Sidebar
        user={user}
        teams={teams}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((value) => !value)}
        onSignOut={onSignOut}
        className="fixed inset-y-0 left-0 z-40 hidden md:flex"
      />

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-[var(--tr-color-overlay)]"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          />
          <Sidebar
            user={user}
            teams={teams}
            mobile
            onNavigate={() => setMobileOpen(false)}
            onSignOut={onSignOut}
            className="absolute inset-y-0 left-0 shadow-dialog"
          />
        </div>
      )}

      <div
        className={`min-h-screen transition-[padding] duration-200 ${
          collapsed ? "md:pl-20" : "md:pl-[var(--tr-sidebar-width)]"
        }`}
      >
        <header className="sticky top-0 z-30 flex h-[var(--tr-header-height)] items-center justify-between border-b border-border bg-surface/95 px-4 backdrop-blur md:hidden">
          <div className="flex items-center gap-3">
            <TeamMark size="md" />
            <span className="font-bold tracking-tight">TeamRoom</span>
          </div>
          <IconButton
            aria-label="Open navigation"
            variant="secondary"
            onClick={() => setMobileOpen(true)}
          >
            <svg className="h-5 w-5" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </IconButton>
        </header>

        <main className="mx-auto w-full max-w-[var(--tr-content-width)] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children ?? <Outlet />}
        </main>
      </div>
    </div>
  );
}
