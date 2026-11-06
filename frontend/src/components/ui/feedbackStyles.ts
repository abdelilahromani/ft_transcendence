export type FeedbackTone = "info" | "success" | "warning" | "danger";

export const feedbackToneClasses: Record<FeedbackTone, string> = {
  info: "border-brand/25 bg-brand-soft text-[var(--tr-color-brand-strong)]",
  success: "border-success/25 bg-success-soft text-success",
  warning: "border-warning/25 bg-warning-soft text-warning",
  danger: "border-danger/25 bg-danger-soft text-danger",
};
