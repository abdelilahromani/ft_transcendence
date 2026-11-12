import { Trash2 } from "lucide-react";
import type { TeamMember } from "../../types/team";
import type { TeamRole } from "../../types/team";
import {
  formatTeamDate,
  getTeamColor,
  getTeamInitials,
  getTeamRoleStyle,
} from "../../utils/teamDisplay";

type Props = {
  member: TeamMember;
  canChangeRole: boolean;
  canRemove: boolean;
  isChangingRole: boolean;
  isRemoving: boolean;
  onRoleChange: (role: Exclude<TeamRole, "OWNER">) => void;
  onRemove: () => void;
};

export default function MemberRow({
  member,
  canChangeRole,
  canRemove,
  isChangingRole,
  isRemoving,
  onRoleChange,
  onRemove,
}: Props) {
  return (
    <div className="grid gap-4 px-5 py-4 sm:grid-cols-[1fr_auto_auto_auto] sm:items-center">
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
          <p className="truncate font-bold text-[#19192f]">{member.username}</p>
          <p className="truncate text-sm text-[#55556e]">{member.email}</p>
        </div>
      </div>

      <p className="text-sm text-[#55556e]">
        Joined {formatTeamDate(member.joinedAt)}
      </p>

      {canChangeRole ? (
        <select
          value={member.role}
          onChange={(event) =>
            onRoleChange(event.target.value as Exclude<TeamRole, "OWNER">)
          }
          disabled={isChangingRole || isRemoving}
          aria-label={`Role for ${member.username}`}
          className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-bold text-[#19192f] outline-none focus:border-[#ff6836] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <option value="MEMBER">Member</option>
          <option value="MANAGER">Manager</option>
        </select>
      ) : (
        <span
          className={`w-fit rounded-md border px-2.5 py-1 font-mono text-[11px] ${getTeamRoleStyle(member.role)}`}
        >
          {member.role}
        </span>
      )}

      {canRemove ? (
        <button
          type="button"
          onClick={onRemove}
          disabled={isChangingRole || isRemoving}
          aria-label={`Remove ${member.username}`}
          className="cursor-pointer rounded-lg p-2 text-[#55556e] hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Trash2 size={17} />
        </button>
      ) : (
        <span className="hidden w-8 sm:block" />
      )}
    </div>
  );
}
