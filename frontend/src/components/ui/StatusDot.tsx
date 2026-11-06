export type PresenceStatus = "online" | "away" | "busy" | "offline";

type StatusDotProps = {
  status: PresenceStatus;
  showLabel?: boolean;
  className?: string;
};

const statusStyles: Record<PresenceStatus, { label: string; colour: string }> = {
  online: { label: "Online", colour: "bg-success" },
  away: { label: "Away", colour: "bg-warning" },
  busy: { label: "Busy", colour: "bg-danger" },
  offline: { label: "Offline", colour: "bg-border-strong" },
};

export default function StatusDot({
  status,
  showLabel = false,
  className = "",
}: StatusDotProps) {
  const currentStatus = statusStyles[status];

  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <span
        className={`h-2.5 w-2.5 shrink-0 rounded-full ${currentStatus.colour}`}
        aria-hidden="true"
      />
      {showLabel ? (
        <span className="text-xs text-muted">{currentStatus.label}</span>
      ) : (
        <span className="sr-only">{currentStatus.label}</span>
      )}
    </span>
  );
}
