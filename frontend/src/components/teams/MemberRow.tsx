import { Trash2 } from "lucide-react";
import type { TeamMember } from "../../types/team";
import type { TeamRole } from "../../types/team";
import {
  formatTeamDate,
  getTeamColor,
  getTeamInitials,
  getTeamRoleStyle,
} from "../../utils/teamDisplay";
import TeamSelect, { type TeamSelectOption } from "./TeamSelect";

type EditableTeamRole = TeamRole;
type DisplayTeamMember = Omit<TeamMember, "role"> & {
  role: TeamRole | "ADMIN";
};

const roleOptions: TeamSelectOption<EditableTeamRole>[] = [
  {
    value: "MEMBER",
    label: "Member",
    description: "Standard team access",
    leading: <span className="size-2.5 shrink-0 rounded-full bg-ink-500" />,
  },
  {
    value: "MANAGER",
    label: "Manager",
    description: "Manage members and invitations",
    leading: <span className="size-2.5 shrink-0 rounded-full bg-id-blue" />,
  },
];

type Props = {
  member: DisplayTeamMember;
  canChangeRole: boolean;
  canRemove: boolean;
  isChangingRole: boolean;
  isRemoving: boolean;
  roleError?: string;
  onRoleChange?: (role: EditableTeamRole) => void;
  onRemove?: () => void;
};

export default function MemberRow({
  member,
  canChangeRole,
  canRemove,
  isChangingRole,
  isRemoving,
  roleError,
  onRoleChange,
  onRemove,
}: Props) {
  return (
    <div className="grid gap-4 px-5 py-4 md:grid-cols-[minmax(0,1fr)_auto_auto] md:items-center md:px-6">
      <div className="flex min-w-0 items-center gap-4">
        {member.avatarUrl ? (
          <img
            src={member.avatarUrl}
            alt=""
            className="h-11 w-11 shrink-0 rounded-full object-cover"
          />
        ) : (
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
            style={{ backgroundColor: getTeamColor(member.userId) }}
          >
            {getTeamInitials(member.username)}
          </span>
        )}

        <div className="min-w-0">
          <p className="truncate font-bold text-ink-900">{member.username}</p>
          {member.email && <p className="truncate text-sm text-ink-600">{member.email}</p>}
        </div>
      </div>

      <p className="text-sm text-ink-600 md:text-right">
        Joined {formatTeamDate(member.joinedAt)}
      </p>

      <div className="flex items-center gap-2 md:justify-end">
        {canChangeRole && member.role !== "ADMIN" ? (
          <TeamSelect
            value={member.role as EditableTeamRole}
            options={roleOptions}
            placeholder="Choose role"
            ariaLabel={`Role for ${member.username}`}
            disabled={isChangingRole || isRemoving}
            error={roleError}
            className="w-36"
            variant="compact"
            onChange={(role) => onRoleChange?.(role)}
          />
        ) : (
          <span
            className={`w-fit rounded-md border px-2.5 py-1 font-mono text-[11px] ${getTeamRoleStyle(member.role)}`}
          >
            {member.role}
          </span>
        )}

        {canRemove && (
          <button
            type="button"
            onClick={onRemove}
            disabled={isChangingRole || isRemoving}
            aria-label={`Remove ${member.username}`}
            title={`Remove ${member.username}`}
            className="flex size-9 cursor-pointer items-center justify-center rounded-lg border border-ink-200 bg-white text-ink-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 size={15} />
          </button>
        )}
      </div>
    </div>
  );
}
