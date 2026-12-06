import type { ReactNode } from "react";
import { Link } from "react-router-dom";

type AuthLayoutProps = {
  title: string;
  description: string;
  children: ReactNode;
};

function TeamRoomMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect
        x="10"
        y="10"
        width="12"
        height="12"
        rx="3"  
        className="fill-brand-500"
      />
      <circle cx="16" cy="4.5" r="3" fill="currentColor" />
      <circle cx="27.5" cy="16" r="3" fill="currentColor" />
      <circle cx="16" cy="27.5" r="3" fill="currentColor" />
      <circle cx="4.5" cy="16" r="3" className="fill-gold-400" />
    </svg>
  );
}

export default function AuthLayout({
  title,
  description,
  children,
}: AuthLayoutProps) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(420px,520px)]">
      <aside className="relative hidden flex-col overflow-hidden bg-ink-900 p-10 text-white lg:flex">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(150deg,var(--color-ocean-700)_0%,var(--color-ink-900)_60%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-48 -right-40 size-[560px] rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--color-brand-500)_38%,transparent),transparent_62%)]"
        />

        <Link to="/" className="relative flex items-center gap-2.5 self-start">
          <TeamRoomMark />
          <span className="text-xl font-extrabold tracking-tight">
            TeamRoom
          </span>
        </Link>

        <div className="relative mt-[7vh] max-w-md">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-400">
            A workspace for work done together
          </p>
          <h2 className="mt-4 text-balance text-[44px] font-bold leading-[1.05] tracking-tight xl:text-[52px]">
            Make room for good work.
          </h2>
          <p className="mt-4 max-w-sm text-base leading-relaxed text-white/75">
            Plan tasks, share ideas, and pick up where your teammates left off.
          </p>
        </div>

        <div className="relative -mx-4 mt-6 min-h-[260px] flex-1">
          <img
            src="/auth-art.webp"
            alt=""
            className="absolute inset-0 size-full object-contain"
          />
        </div>
      </aside>

      <main className="flex min-h-dvh flex-col justify-center bg-white px-6 py-10 text-ink-900 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <Link to="/" className="mb-8 flex items-center gap-2 lg:hidden">
            <TeamRoomMark size={26} />
            <span className="text-lg font-extrabold">TeamRoom</span>
          </Link>
          <h1 className="text-[24px] font-bold tracking-tight">{title}</h1>
          <p className="mt-1 text-sm text-ink-600">{description}</p>
          {children}
        </div>
      </main>
    </div>
  );
}
