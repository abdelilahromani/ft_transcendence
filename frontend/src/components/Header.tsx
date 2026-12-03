import type { ReactNode } from "react";
import { Link } from "react-router-dom";

type HeaderProps = {
  children?: ReactNode;
  isAuthenticated: boolean;
  isCheckingSession: boolean;
};

export default function Header({ children, isAuthenticated, isCheckingSession }: HeaderProps) {
  return (
    <header className="relative isolate overflow-hidden bg-ink-900 text-white">
      {/* gradient bg */}
      <div
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "linear-gradient(110deg, var(--color-ocean-700) 0%, var(--color-ocean-900) 38%, var(--color-ink-900) 76%)",
        }}
      />

      <div
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(ellipse at 5% 0%, color-mix(in srgb, var(--color-ocean-300) 30%, transparent), transparent 45%)",
        }}
      />

      <div
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(ellipse at 100% 95%, color-mix(in srgb, var(--color-brand-500) 14%, transparent), transparent 38%)",
        }}
      />

      {/* pattern grid */}
      <div
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          backgroundImage: `
            linear-gradient(color-mix(in srgb, var(--color-white) 3.5%, transparent) 1px, transparent 1px),
            linear-gradient(90deg, color-mix(in srgb, var(--color-white) 3.5%, transparent) 1px, transparent 1px)
          `,
          backgroundSize: "48px 48px",
        }}
      />

      {/* navbar */}
      <nav className="relative mx-auto flex h-[72px] max-w-6xl items-center justify-between px-5">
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
                  className="fill-brand-500"
                ></rect>
                <circle cx="16" cy="4.5" r="3" fill="currentColor"></circle>
                <circle cx="27.5" cy="16" r="3" fill="currentColor"></circle>
                <circle cx="16" cy="27.5" r="3" fill="currentColor"></circle>
                <circle cx="4.5" cy="16" r="3" className="fill-gold-400"></circle>
              </svg>
            </div>

            <span className="text-lg font-bold tracking-tight">TeamRoom</span>
          </Link>

          <div className="hidden items-center gap-7 text-[13px] text-ink-300 md:flex">
            <a href="#features" className="hover:text-white">
              Features
            </a>
            <a href="#roles" className="hover:text-white">
              Roles
            </a>
            <a href="#about" className="hover:text-white">
              About
            </a>
          </div>
        </div>

        <div className="flex items-center gap-7">
          {!isCheckingSession && (
            <Link
              className="text-[13px] font-semibold hover:text-brand-300"
              to={isAuthenticated ? "/app" : "/login"}
            >
              {isAuthenticated ? "Dashboard" : "Sign in"}
            </Link>
          )}
        </div>
      </nav>

      {/* optional content to add inside header */}
      {children && <div className="relative">{children}</div>}
    </header>
  );
}
