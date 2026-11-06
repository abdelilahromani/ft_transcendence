import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { TeamMark } from "./ui";

type HeaderProps = {
  children?: ReactNode;
};

export default function Header({ children }: HeaderProps) {
  return (
    <header className="relative isolate overflow-hidden bg-shell text-white">
      <div className="teamroom-grid pointer-events-none absolute inset-0 -z-10" />
      <div className="pointer-events-none absolute -left-24 -top-32 -z-10 h-80 w-80 rounded-full bg-brand/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 right-0 -z-10 h-96 w-96 rounded-full bg-accent/15 blur-3xl" />

      <nav className="relative mx-auto flex h-[var(--tr-header-height)] max-w-[var(--tr-content-width)] items-center justify-between px-5 sm:px-6 lg:px-8">
        <div className="flex items-center gap-10">
          <Link to="/" className="flex items-center gap-3">
            <TeamMark onDark />
            <span className="text-lg font-bold tracking-tight">TeamRoom</span>
          </Link>

          <div className="hidden items-center gap-7 text-[13px] text-slate-300 md:flex">
            <Link to="/#features" className="hover:text-white">
              Features
            </Link>

            <Link to="/docs/api" className="hover:text-white">
              API docs
            </Link>
          </div>
        </div>

        <Link
          className="rounded-md border border-white/20 px-3 py-2 text-[13px] font-semibold text-white transition-colors hover:border-white/40 hover:bg-white/10"
          to="/login"
        >
          Sign in
        </Link>
      </nav>

      {children && <div className="relative">{children}</div>}
    </header>
  );
}
