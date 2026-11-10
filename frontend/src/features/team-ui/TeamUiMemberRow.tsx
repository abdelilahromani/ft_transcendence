import { useState } from "react";
import type { ReactNode } from "react";
import type { TeamUiMember, TeamUiRole } from "./TeamUiTypes";

type TeamUiMemberRowProps = {
  actions?: ReactNode;
  member: TeamUiMember;
};

export default function TeamUiMemberRow({
  actions,
  member,
}: TeamUiMemberRowProps) {
  return (
    <li className="grid gap-4 border-b border-slate-200 py-6 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div className="flex min-w-0 items-center gap-4">
        <TeamUiMemberAvatar member={member} />
        <div className="min-w-0">
          <p className="truncate text-base font-bold text-slate-950">
            {member.username}
          </p>
          <p className="mt-1 truncate text-sm text-slate-500">
            {member.email}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 pl-14 sm:justify-end sm:pl-0">
        <span className="font-mono text-xs text-slate-500">
          Joined {formatTeamUiMemberDate(member.joinedAt)}
        </span>
        {actions ?? <TeamUiMemberRoleBadge role={member.role} />}
      </div>
    </li>
  );
}

function TeamUiMemberAvatar({ member }: TeamUiMemberRowProps) {
  const [imageFailed, setImageFailed] = useState(false);

  if (member.avatarUrl && !imageFailed) {
    return (
      <img
        alt=""
        className="size-10 shrink-0 rounded-full object-cover"
        onError={() => setImageFailed(true)}
        src={member.avatarUrl}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className="flex size-10 shrink-0 items-center justify-center rounded-full bg-teal-700 text-sm font-bold text-white"
    >
      {getTeamUiMemberInitials(member.username)}
    </span>
  );
}

export function TeamUiMemberRoleBadge({ role }: { role: TeamUiRole }) {
  const roleStyle =
    role === "OWNER"
      ? "border-orange-300 text-orange-700"
      : role === "MANAGER"
        ? "border-sky-300 text-sky-800"
        : "border-slate-300 text-slate-600";

  return (
    <span
      className={`rounded-md border px-2.5 py-1 font-mono text-xs ${roleStyle}`}
    >
      {role}
    </span>
  );
}

function getTeamUiMemberInitials(username: string) {
  const words = username.trim().split(/\s+/).filter(Boolean);

  if (words.length === 0) {
    return "?";
  }

  return words
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

function formatTeamUiMemberDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "unknown";
  }

  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}
