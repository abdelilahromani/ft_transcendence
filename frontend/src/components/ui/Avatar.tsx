import StatusDot, { type PresenceStatus } from "./StatusDot";

type AvatarProps = {
  name: string;
  src?: string | null;
  size?: "sm" | "md" | "lg" | "xl";
  status?: PresenceStatus;
  className?: string;
};

const sizeClasses = {
  sm: "h-7 w-7 text-[10px]",
  md: "h-9 w-9 text-xs",
  lg: "h-12 w-12 text-sm",
  xl: "h-16 w-16 text-lg",
};

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

export default function Avatar({
  name,
  src,
  size = "md",
  status,
  className = "",
}: AvatarProps) {
  return (
    <span className={`relative inline-flex shrink-0 ${className}`}>
      {src ? (
        <img
          className={`${sizeClasses[size]} rounded-full object-cover ring-1 ring-border`}
          src={src}
          alt={name}
        />
      ) : (
        <span
          className={`${sizeClasses[size]} flex items-center justify-center rounded-full bg-shell font-semibold text-white ring-1 ring-shell-border`}
          role="img"
          aria-label={name}
        >
          {getInitials(name)}
        </span>
      )}

      {status && (
        <StatusDot
          status={status}
          className="absolute bottom-0 right-0 rounded-full border-2 border-white"
        />
      )}
    </span>
  );
}
