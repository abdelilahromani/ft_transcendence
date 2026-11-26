import { NavLink } from "react-router-dom";
import type { LucideIcon } from "lucide-react";

type Props = {
  to: string;
  icon: LucideIcon;
  label: string;
  end?: boolean;
  nested?: boolean;
  badge?: number;
};

export default function SidebarLink({
  to,
  icon: Icon,
  label,
  end = false,
  nested = false,
  badge,
}: Props) {
  return (
    <NavLink
      to={to}
      end={end}
      aria-label={label}
      className={({ isActive }) =>
        `relative flex h-9 w-full items-center justify-center gap-3 rounded-lg text-sm transition-colors sm:justify-start sm:pr-3
        hover:bg-gray-100 hover:text-gray-800
        ${nested ? "sm:pl-11" : "sm:pl-3"}
        ${isActive ? "bg-gray-100 font-bold text-[#19192f]" : "text-[#55556e]"}`
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <span className="absolute -left-2 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-full bg-[#ff6836]" />
          )}

          <Icon size={15} strokeWidth={1.8} />
          <span className="hidden min-w-0 flex-1 truncate sm:block">{label}</span>
          {badge !== undefined && badge > 0 && (
            <span className="absolute right-0 top-0 flex min-w-4 items-center justify-center rounded-full bg-[#fff2ed] px-1 py-0.5 text-[9px] font-bold text-[#c54c25] sm:static sm:min-w-5 sm:px-1.5 sm:text-[10px]">
              {badge > 99 ? "99+" : badge}
            </span>
          )}
        </>
      )}
    </NavLink>
  );
}
