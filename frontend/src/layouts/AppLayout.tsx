import LegalLinks from "../components/LegalLinks";
import { useEffect, useState } from "react";
import { Menu } from "lucide-react";
import { Outlet } from "react-router-dom";
import AppSidebar from "../components/layout/AppSidebar";
import { RealtimeProvider } from "../realtime/RealtimeProvider";

export default function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !document.querySelector("dialog:modal")) {
        setMobileOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen]);

  return (
    <RealtimeProvider>
      <div className="min-h-dvh bg-ink-50 lg:flex">
        <a href="#main-content" tabIndex={0} className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-md focus:bg-white focus:p-3">
          Skip to main content
        </a>
        <header className="flex h-14 items-center border-b border-ink-200 bg-white px-4 lg:hidden">
          <button
            type="button"
            aria-label="Open navigation"
            aria-controls="app-sidebar"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-2 hover:bg-ink-100"
          >
            <Menu className="size-5" aria-hidden="true" />
          </button>

          <span className="ml-2 font-bold text-ink-900">
            TeamRoom
          </span>
        </header>

        {mobileOpen && (
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          />
        )}

        <AppSidebar
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
          desktopCollapsed={desktopCollapsed}
          onToggleDesktop={() => setDesktopCollapsed((collapsed) => !collapsed)}
        />

        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1">
          <Outlet />
          <footer className="px-5"><LegalLinks /></footer>
        </main>
      </div>
    </RealtimeProvider>
  );
}
