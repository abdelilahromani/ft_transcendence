export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export const buttonVariantClasses: Record<ButtonVariant, string> = {
  primary:
    "border-brand bg-brand text-white shadow-sm hover:border-brand-hover hover:bg-brand-hover",
  secondary:
    "border-border-strong bg-surface text-ink shadow-sm hover:bg-surface-muted",
  ghost:
    "border-transparent bg-transparent text-muted hover:bg-surface-muted hover:text-ink",
  danger:
    "border-danger bg-danger text-white shadow-sm hover:brightness-90",
};
