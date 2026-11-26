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
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen]);

  return (
    <RealtimeProvider>
      <div className="min-h-dvh bg-[#f7f8fa] lg:flex">
        <header className="flex h-14 items-center border-b border-gray-200 bg-white px-4 lg:hidden">
          <button
            type="button"
            aria-label="Open navigation"
            aria-controls="app-sidebar"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-2 hover:bg-gray-100"
          >
            <Menu className="size-5" aria-hidden="true" />
          </button>

          <span className="ml-2 font-bold text-[#1a1a2e]">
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

        <main className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>
    </RealtimeProvider>
  );
}
