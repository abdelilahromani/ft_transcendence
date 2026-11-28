import { NavLink } from "react-router-dom";
import type { LucideIcon } from "lucide-react";

type Props = {
  to: string;
  icon: LucideIcon;
  label: string;
  end?: boolean;
  nested?: boolean;
  compact?: boolean;
  badge?: number;
  badgeLabel?: string;
};

export default function SidebarLink({
  to,
  icon: Icon,
  label,
  end = false,
  nested = false,
  compact = false,
  badge,
  badgeLabel = "pending invitations",
}: Props) {
  return (
    <NavLink
      to={to}
      end={end}
      title={compact ? label : undefined}
      aria-label={label}
      className={({ isActive }) =>
        `relative flex h-9 w-full items-center justify-center gap-3 rounded-lg text-sm transition-colors sm:justify-start sm:pr-3
        hover:bg-gray-100 hover:text-gray-800
        ${nested ? "pl-11" : "pl-3"}
        ${compact ? "lg:justify-center lg:gap-0 lg:px-0" : ""}
        ${isActive ? "bg-gray-100 font-bold text-[#19192f]" : "text-[#55556e]"}`
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <span className="absolute -left-2 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-full bg-[#ff6836]" />
          )}

          <Icon size={15} strokeWidth={1.8} />
          <span className={`min-w-0 flex-1 truncate ${compact ? "lg:sr-only" : ""}`}>
            {label}
          </span>
          {badge !== undefined && badge > 0 && (
            <span 
              className={`flex size-5 shrink-0 items-center justify-center rounded-full bg-[#fff2ed] px-1.5 text-[11px] font-bold text-[#c54c25] ${compact ? "lg:absolute lg:right-0 lg:top-0 lg:min-w-4 lg:px-1" : ""}`}
              aria-label={`${badge} ${badgeLabel}`}
            >
              {badge > 99 ? "99+" : badge}
            </span>
          )}
        </>
      )}
    </NavLink>
  );
}
