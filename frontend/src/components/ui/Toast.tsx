import { useEffect } from "react";
import FeedbackIcon from "./FeedbackIcon";
import IconButton from "./IconButton";
import type { FeedbackTone } from "./feedbackStyles";

export type ToastMessage = {
  id: string;
  title: string;
  description?: string;
  tone?: FeedbackTone;
};

type ToastProps = Omit<ToastMessage, "id"> & {
  onDismiss?: () => void;
  duration?: number;
};

const accentClasses: Record<FeedbackTone, string> = {
  info: "border-l-brand text-brand",
  success: "border-l-success text-success",
  warning: "border-l-warning text-warning",
  danger: "border-l-danger text-danger",
};

export default function Toast({
  title,
  description,
  tone = "info",
  onDismiss,
  duration = 4000,
}: ToastProps) {
  useEffect(() => {
    if (!onDismiss || duration <= 0) return;

    const timeout = window.setTimeout(onDismiss, duration);
    return () => window.clearTimeout(timeout);
  }, [duration, onDismiss]);

  return (
    <div
      className={`flex w-full items-start gap-3 rounded-lg border border-border border-l-4 bg-surface p-4 text-ink shadow-card ${accentClasses[tone]}`}
      role={tone === "danger" ? "alert" : "status"}
    >
      <FeedbackIcon tone={tone} className="mt-0.5 h-5 w-5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink">{title}</p>
        {description && (
          <p className="mt-1 text-sm leading-5 text-muted">{description}</p>
        )}
      </div>

      {onDismiss && (
        <IconButton
          aria-label="Dismiss notification"
          size="sm"
          className="-mr-2 -mt-2"
          onClick={onDismiss}
        >
          <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="m6 6 8 8M14 6l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </IconButton>
      )}
    </div>
  );
}

type ToastViewportProps = {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
};

export function ToastViewport({ toasts, onDismiss }: ToastViewportProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed left-4 right-4 top-4 z-[80] flex flex-col gap-3 sm:left-auto sm:w-96"
      aria-live="polite"
      aria-label="Notifications"
    >
      {toasts.map((toast) => (
        <Toast
          key={toast.id}
          title={toast.title}
          description={toast.description}
          tone={toast.tone}
          onDismiss={() => onDismiss(toast.id)}
        />
      ))}
    </div>
  );
}
