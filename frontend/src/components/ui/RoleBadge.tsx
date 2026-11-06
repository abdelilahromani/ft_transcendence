import Badge, { type BadgeTone } from "./Badge";

export type TeamRole = "OWNER" | "MANAGER" | "MEMBER";

type RoleBadgeProps = {
  role: TeamRole;
  className?: string;
};

const roleTones: Record<TeamRole, BadgeTone> = {
  OWNER: "accent",
  MANAGER: "brand",
  MEMBER: "neutral",
};

export default function RoleBadge({ role, className = "" }: RoleBadgeProps) {
  const label = role.charAt(0) + role.slice(1).toLowerCase();

  return (
    <Badge tone={roleTones[role]} className={className}>
      {label}
    </Badge>
  );
}
