import Badge, { type BadgeTone } from "./Badge";

export type GlobalRole = "ADMIN" | "MODERATOR" | "USER" | "GUEST";

type GlobalRoleBadgeProps = {
  role: GlobalRole;
  className?: string;
};

const roleTones: Record<GlobalRole, BadgeTone> = {
  ADMIN: "danger",
  MODERATOR: "brand",
  USER: "neutral",
  GUEST: "warning",
};

export default function GlobalRoleBadge({
  role,
  className = "",
}: GlobalRoleBadgeProps) {
  const label = role.charAt(0) + role.slice(1).toLowerCase();

  return (
    <Badge tone={roleTones[role]} className={className}>
      {label}
    </Badge>
  );
}
