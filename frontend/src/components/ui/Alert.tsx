import type { ReactNode } from "react";
import FeedbackIcon from "./FeedbackIcon";
import IconButton from "./IconButton";
import {
  feedbackToneClasses,
  type FeedbackTone,
} from "./feedbackStyles";

type AlertProps = {
  children: ReactNode;
  title?: string;
  tone?: FeedbackTone;
  onDismiss?: () => void;
  className?: string;
};

export default function Alert({
  children,
  title,
  tone = "info",
  onDismiss,
  className = "",
}: AlertProps) {
  return (
    <div
      className={`flex items-start gap-3 rounded-lg border p-4 ${feedbackToneClasses[tone]} ${className}`}
      role={tone === "danger" ? "alert" : "status"}
    >
      <FeedbackIcon tone={tone} className="mt-0.5 h-5 w-5 shrink-0" />

      <div className="min-w-0 flex-1 text-sm leading-5">
        {title && <p className="font-semibold">{title}</p>}
        <div className={title ? "mt-1" : ""}>{children}</div>
      </div>

      {onDismiss && (
        <IconButton
          aria-label="Dismiss message"
          size="sm"
          variant="ghost"
          className="-mr-2 -mt-2 text-current hover:bg-white/40"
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
