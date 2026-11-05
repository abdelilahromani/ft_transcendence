import type { ButtonHTMLAttributes, ReactNode } from "react";
import {
  buttonVariantClasses,
  type ButtonSize,
  type ButtonVariant,
} from "./buttonStyles";

const iconButtonSizeClasses: Record<ButtonSize, string> = {
  sm: "h-8 w-8",
  md: "h-10 w-10",
  lg: "h-12 w-12",
};

type IconButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "aria-label" | "children"
> & {
  "aria-label": string;
  children: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
};

export default function IconButton({
  children,
  variant = "ghost",
  size = "md",
  loading = false,
  className = "",
  disabled,
  type = "button",
  ...props
}: IconButtonProps) {
  const classes = [
    "inline-flex shrink-0 items-center justify-center rounded-md border",
    "transition-[background-color,border-color,color,filter,transform] duration-150",
    "active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 disabled:active:translate-y-0",
    buttonVariantClasses[variant],
    iconButtonSizeClasses[size],
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      {...props}
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
    >
      {loading ? (
        <span
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent"
          aria-hidden="true"
        />
      ) : (
        children
      )}
    </button>
  );
}
