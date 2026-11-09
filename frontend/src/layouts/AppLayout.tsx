import { Plus } from "lucide-react";
import { Link, Outlet } from "react-router-dom";

export default function AppLayout() {
  return (
    <div className="flex min-h-screen bg-[#f7f8fa]">
      {/* Temporary sidebar */}
      <aside className="w-60 shrink-0 border-r border-gray-200 bg-white">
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

          <button className="p-2 hover:bg-gray-200 rounded-lg cursor-pointer">
            <Plus size={16} />
          </button>
        </div>

        <nav className="flex flex-col gap-3">
          <Link to="/app" className="text-sm hover:text-orange-600">
            Home
          </Link>

          <Link to="/app/tasks" className="text-sm hover:text-orange-600">
            My tasks
          </Link>
        </nav>
      </aside>

      {/* Child routes render here */}
      <main className="min-w-0 flex-1">
        <Outlet />
      </main>
    </div>
  );
}
