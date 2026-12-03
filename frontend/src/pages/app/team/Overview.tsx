import {
  ArrowLeft,
  CalendarDays,
  Pencil,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import TeamManagement from "../../../components/teams/TeamManagement";
import TeamFormModal from "../../../components/teams/TeamFormModal";
import type { TeamFormValues } from "../../../components/teams/TeamFormModal";
import TeamPageHeader from "../../../components/teams/TeamPageHeader";
import { useTeam, useTeamMembers, useUpdateTeam } from "../../../hooks/useTeams";
import type { TeamMember, TeamRole } from "../../../types/team";
import {
  formatTeamDate,
  getTeamColor,
  getTeamInitials,
  getTeamRoleStyle,
} from "../../../utils/teamDisplay";

export default function TeamOverview() {
  const { teamId = "" } = useParams();
  const { data: team, isPending, isError, error, refetch } = useTeam(teamId);
  const membersQuery = useTeamMembers(teamId);
  const updateTeam = useUpdateTeam(teamId);
  const [isEditOpen, setIsEditOpen] = useState(false);

  function openEditModal() {
    updateTeam.reset();
    setIsEditOpen(true);
  }

  function closeEditModal() {
    if (updateTeam.isPending) return;

    updateTeam.reset();
    setIsEditOpen(false);
  }

  async function handleUpdateTeam(values: TeamFormValues) {
    await updateTeam.mutateAsync({
      name: values.name,
      description: values.description || null,
    });
    closeEditModal();
  }

  if (isPending) {
    return <OverviewLoading />;
  }

  if (isError || !team) {
    return (
      <div className="mx-auto max-w-6xl px-8 py-10">
        <Link
          to="/app/teams"
          className="inline-flex items-center gap-2 text-sm font-bold text-[#55556e] hover:text-[#19192f]"
        >
          <ArrowLeft size={16} />
          Back to teams
        </Link>

        <div className="mt-8 rounded-xl border border-gray-200 bg-white p-10 text-center">
          <h1 className="text-xl font-bold text-[#19192f]">
            Could not load this team
          </h1>
          <p className="mt-2 text-sm text-[#55556e]">
            {error instanceof Error ? error.message : "Try again in a moment."}
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="mt-5 cursor-pointer rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-bold text-[#19192f] hover:bg-gray-50"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-8 py-10">
      <TeamPageHeader
        team={team}
        sectionLabel="Team overview"
        title={team.name}
        description={
          team.description || "This team does not have a description yet."
        }
        action={
          team.permissions.canEditTeam ? (
            <button
              type="button"
              onClick={openEditModal}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-bold text-[#19192f] hover:bg-gray-50"
            >
              <Pencil size={16} aria-hidden="true" />
              Edit team
            </button>
          ) : undefined
        }
      />

      <section aria-labelledby="team-details-title" className="mt-8">
        <h2
          id="team-details-title"
          className="mb-4 text-lg font-bold text-[#19192f]"
        >
          Team details
        </h2>

        <div className="grid overflow-hidden rounded-xl border border-gray-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-gray-200">
          <DetailItem
            icon={UsersRound}
            label="Members"
            value={`${team.memberCount} ${team.memberCount === 1 ? "person" : "people"}`}
          />
          <DetailItem
            icon={ShieldCheck}
            label="Your role"
            value={team.isTeamAdmin ? "ADMIN" : (team.role ?? "MEMBER")}
            role={team.role ?? undefined}
            isTeamAdmin={team.isTeamAdmin}
          />
          <DetailItem
            icon={CalendarDays}
            label={team.isTeamAdmin ? "Created" : "Joined"}
            value={formatTeamDate(team.joinedAt ?? team.createdAt)}
          />
        </div>
      </section>

      <section
        aria-labelledby="overview-members-title"
        className="mt-8 overflow-hidden rounded-xl border border-gray-200 bg-white"
      >
        <div className="px-5 py-5 sm:px-6">
          <p className="font-mono text-xs tracking-[0.16em] text-[#55556e]">
            MEMBERS
          </p>
          <div>
            <h2
              id="overview-members-title"
              className="mt-3 text-xl font-bold text-[#19192f]"
            >
              People in this team
            </h2>
            <p className="mt-1 text-sm text-[#55556e]">
              Member information and their current team permissions.
            </p>
          </div>
        </div>

        {membersQuery.isPending ? (
          <OverviewMembersLoading />
        ) : membersQuery.isError ? (
          <div className="border-t border-gray-200 px-6 py-8 text-center">
            <p role="alert" className="font-bold text-[#19192f]">
              Could not load team members
            </p>
            <p className="mt-1 text-sm text-[#55556e]">
              {membersQuery.error instanceof Error
                ? membersQuery.error.message
                : "Try loading the member list again."}
            </p>
            <button
              type="button"
              onClick={() => void membersQuery.refetch()}
              className="mt-4 cursor-pointer rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-bold text-[#19192f] hover:bg-gray-50"
            >
              Try again
            </button>
          </div>
        ) : (
          <div className="divide-y divide-gray-200 border-t border-gray-200">
            <OverviewMemberRow
              member={{
                ...team.admin,
                role: "ADMIN",
                joinedAt: team.createdAt,
              }}
            />
            {(membersQuery.data ?? []).map((member) => (
              <OverviewMemberRow key={member.userId} member={member} />
            ))}
          </div>
        )}
      </section>

      <TeamManagement
        teamId={team.id}
        teamName={team.name}
        canDeleteTeam={team.permissions.canDeleteTeam}
      />

      {isEditOpen && team.permissions.canEditTeam && (
        <TeamFormModal
          title="Edit team"
          submitLabel="Save changes"
          isSubmitting={updateTeam.isPending}
          initialValues={{
            name: team.name,
            description: team.description ?? "",
          }}
          onClose={closeEditModal}
          onSubmit={handleUpdateTeam}
        />
      )}
    </div>
  );
}

type DetailItemProps = {
  icon: typeof UsersRound;
  label: string;
  value: string;
  role?: TeamRole;
  isTeamAdmin?: boolean;
};

function DetailItem({
  icon: Icon,
  label,
  value,
  role,
  isTeamAdmin,
}: DetailItemProps) {
  return (
    <div className="p-6">
      <div className="flex items-center gap-2 text-[#55556e]">
        <Icon size={17} strokeWidth={1.8} />
        <span className="text-sm">{label}</span>
      </div>
      {role || isTeamAdmin ? (
        <span
          className={`mt-3 inline-block rounded-md border px-2.5 py-1 font-mono text-[11px] ${getTeamRoleStyle(isTeamAdmin ? "ADMIN" : role!)}`}
        >
          {value}
        </span>
      ) : (
        <p className="mt-3 font-bold text-[#19192f]">{value}</p>
      )}
    </div>
  );
}

const rolePermissionText = {
  ADMIN: "Full team control",
  MANAGER: "Can manage members and invitations",
  MEMBER: "Standard team access",
} satisfies Record<TeamRole | "ADMIN", string>;

type OverviewMember = Omit<TeamMember, "role"> & {
  role: TeamRole | "ADMIN";
};

function OverviewMemberRow({ member }: { member: OverviewMember }) {
  return (
    <div className="grid gap-4 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center sm:px-6">
      <div className="flex min-w-0 items-center gap-4">
        {member.avatarUrl ? (
          <img
            src={member.avatarUrl}
            alt=""
            className="size-11 shrink-0 rounded-full object-cover"
          />
        ) : (
          <span
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
            style={{ backgroundColor: getTeamColor(member.userId) }}
          >
            {getTeamInitials(member.username)}
          </span>
        )}

        <div className="min-w-0">
          <p className="truncate font-bold text-[#19192f]">
            {member.username}
          </p>
          <p className="truncate text-sm text-[#55556e]">
            {member.email}
          </p>
        </div>
      </div>

      <p className="text-sm text-[#55556e] sm:text-right">
        Joined {formatTeamDate(member.joinedAt)}
      </p>

      <div className="sm:min-w-52 sm:text-right">
        <span
          className={`inline-block rounded-md border px-2.5 py-1 font-mono text-[11px] ${getTeamRoleStyle(member.role)}`}
        >
          {member.role}
        </span>
        <p className="mt-1.5 text-xs text-[#77778c]">
          {rolePermissionText[member.role]}
        </p>
      </div>
    </div>
  );
}

function OverviewMembersLoading() {
  return (
    <div
      className="divide-y divide-gray-200 border-t border-gray-200"
      aria-label="Loading team members"
    >
      {[1, 2, 3].map((item) => (
        <div
          key={item}
          className="grid animate-pulse gap-4 px-5 py-4 sm:grid-cols-[1fr_auto_auto] sm:items-center sm:px-6"
        >
          <div className="h-11 max-w-72 rounded-lg bg-gray-100" />
          <div className="h-5 w-28 rounded bg-gray-100" />
          <div className="h-10 w-48 rounded-lg bg-gray-100" />
        </div>
      ))}
    </div>
  );
}

function OverviewLoading() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse px-8 py-10">
      <div className="h-4 w-56 rounded bg-gray-200" />
      <div className="mt-5 h-10 w-72 rounded bg-gray-200" />
      <div className="mt-4 h-5 w-3/5 rounded bg-gray-200" />
      <div className="mt-12 grid gap-4 sm:grid-cols-3">
        {[1, 2, 3].map((item) => (
          <div key={item} className="h-32 rounded-xl bg-gray-200" />
        ))}
      </div>
    </div>
  );
}
