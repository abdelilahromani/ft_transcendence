import type { SelectHTMLAttributes } from "react";
import { fieldBaseClasses, getFieldBorderClasses } from "./fieldStyles";

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  error?: boolean;
};

export default function Select({
  error = false,
  className = "",
  "aria-invalid": ariaInvalid,
  children,
  ...props
}: SelectProps) {
  const classes = [
    fieldBaseClasses,
    getFieldBorderClasses(error),
    "h-10 appearance-none px-3 pr-10",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="relative">
      <select
        {...props}
        className={classes}
        aria-invalid={error ? true : ariaInvalid}
      >
        {children}
      </select>

      <svg
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        aria-hidden="true"
      >
        <path d="m6 8 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
