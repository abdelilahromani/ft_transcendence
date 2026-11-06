import type { ReactNode } from "react";

type ActivityItemProps = {
  title: string;
  description?: string;
  time: string;
  dateTime?: string;
  icon?: ReactNode;
  className?: string;
};

export default function ActivityItem({
  title,
  description,
  time,
  dateTime,
  icon,
  className = "",
}: ActivityItemProps) {
  return (
    <div className={`flex items-start gap-3 py-3 ${className}`}>
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
        {icon ?? <span className="h-2 w-2 rounded-full bg-accent" />}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p className="text-sm font-semibold text-ink">{title}</p>
          <time className="shrink-0 text-xs text-muted" dateTime={dateTime}>
            {time}
          </time>
        </div>
        {description && (
          <p className="mt-0.5 text-sm leading-5 text-muted">{description}</p>
        )}
      </div>
    </div>
  );
}
