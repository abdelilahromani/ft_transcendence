import { NavLink } from "react-router-dom";
import type { LucideIcon } from "lucide-react";

type Props = {
  to: string;
  icon: LucideIcon;
  label: string;
  end?: boolean;
  nested?: boolean;
};

export default function SidebarLink({
  to,
  icon: Icon,
  label,
  end = false,
  nested = false,
}: Props) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `relative flex h-9 w-full items-center gap-3 rounded-lg pr-3 text-sm transition-colors
        hover:bg-gray-100 hover:text-gray-800
        ${nested ? "pl-11" : "pl-3"}
        ${isActive ? "bg-gray-100 font-bold text-[#19192f]" : "text-[#55556e]"}`
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <span className="absolute -left-2 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-full bg-[#ff6836]" />
          )}

          <Icon size={15} strokeWidth={1.8} />
          <span>{label}</span>
        </>
      )}
    </NavLink>
  );
}
