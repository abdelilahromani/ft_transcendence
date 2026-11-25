import { Outlet } from "react-router-dom";
import AppSidebar from "../components/layout/AppSidebar";
import { RealtimeProvider } from "../realtime/RealtimeProvider";

export default function AppLayout() {
  return (
    <RealtimeProvider>
      <div className="flex min-h-screen bg-[#f7f8fa]">
        <AppSidebar />

        <main className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>
    </RealtimeProvider>
  );
}
