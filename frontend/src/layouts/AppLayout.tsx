import { Outlet } from "react-router-dom";
import AppSidebar from "../components/layout/AppSidebar";

export default function AppLayout() {
  return (
    <div className="flex min-h-screen bg-[#f7f8fa]">
      <AppSidebar />

      <main className="min-w-0 flex-1">
        <Outlet />
      </main>
    </div>
  );
}
