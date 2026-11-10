import type { ReactNode } from "react";
import { Link } from "react-router-dom";

type HeaderProps = {
  children?: ReactNode;
};

export default function Header({ children }: HeaderProps) {
  return (
    <header className="relative isolate overflow-hidden bg-[#17172c] text-white">
      {/* gradient bg */}
      <div
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "linear-gradient(110deg, #074875 0%, #102d50 38%, #191a33 76%, #1b192c 100%)",
        }}
      />

      <div
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(ellipse at 5% 0%, rgba(67, 177, 204, 0.3), transparent 45%)",
        }}
      />

      <div
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(ellipse at 100% 95%, rgba(255, 104, 54, 0.14), transparent 38%)",
        }}
      />

      {/* pattern grid */}
      <div
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          backgroundImage: `
            linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)
          `,
          backgroundSize: "48px 48px",
        }}
      />

      {/* navbar */}
      <nav className="relative mx-auto flex h-[72px] max-w-[1000px] items-center justify-between px-5">
        <div className="flex items-center gap-10">
          <Link to="/" className="flex items-center gap-3">
            <div className="relative h-6 w-6 shrink-0">
              <svg
                width="22"
                height="22"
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

          <div className="hidden items-center gap-7 text-[13px] text-slate-300 md:flex">
            <Link to="/#features" className="hover:text-white">
              Features
            </Link>

            <Link to="/#roles" className="hover:text-white">
              Roles
            </Link>

            <Link to="/#about" className="hover:text-white">
              About this prototype
            </Link>
          </div>
        </div>

        <div className="flex items-center gap-7">
          <span className="text-slate-200" aria-hidden="true">
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M20.985 12.486A9 9 0 0 1 11.514 3.015a9 9 0 1 0 9.47 9.47Z" />
            </svg>
          </span>

          <Link
            className="text-[13px] font-semibold hover:text-orange-400"
            to="/login"
          >
            Sign in
          </Link>
        </div>
      </nav>

      {/* optional content to add inside header */}
      {children && <div className="relative">{children}</div>}
    </header>
  );
}
