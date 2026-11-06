import type { HTMLAttributes } from "react";

type CardProps = HTMLAttributes<HTMLDivElement> & {
  padding?: "none" | "sm" | "md" | "lg";
  elevated?: boolean;
  tone?: "default" | "muted" | "dark";
};

const paddingClasses = {
  none: "",
  sm: "p-4",
  md: "p-5",
  lg: "p-6",
};

const toneClasses = {
  default: "border-border bg-surface text-ink",
  muted: "border-border bg-surface-muted text-ink",
  dark: "border-shell-border bg-shell text-white",
};

export default function Card({
  padding = "md",
  elevated = false,
  tone = "default",
  className = "",
  ...props
}: CardProps) {
  return (
    <div
      {...props}
      className={`rounded-lg border ${toneClasses[tone]} ${
        elevated ? "shadow-card" : "shadow-sm"
      } ${paddingClasses[padding]} ${className}`}
    />
  );
}
