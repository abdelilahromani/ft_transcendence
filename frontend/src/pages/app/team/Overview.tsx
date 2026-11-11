import { useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  Pencil,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import TeamFormModal from "../../../components/teams/TeamFormModal";
import type { TeamFormValues } from "../../../components/teams/TeamFormModal";
import TeamManagement from "../../../components/teams/TeamManagement";
import { useTeam, useUpdateTeam } from "../../../hooks/useTeams";
import type { TeamRole } from "../../../types/team";
import {
  formatTeamDate,
  getTeamColor,
  getTeamInitials,
  getTeamRoleStyle,
} from "../../../utils/teamDisplay";

export default function TeamOverview() {
  const { teamId = "" } = useParams();
  const { data: team, isPending, isError, error, refetch } = useTeam(teamId);
  const updateTeam = useUpdateTeam(teamId);
  const [isEditOpen, setIsEditOpen] = useState(false);

  function openEditModal() {
    updateTeam.reset();
    setIsEditOpen(true);
  }

  function closeEditModal() {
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
      <header className="border-b border-gray-200 pb-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-mono text-xs tracking-[0.18em] text-[#55556e]">
              <span style={{ color: getTeamColor(team.id) }}>
                {getTeamInitials(team.name)}
              </span>
              TEAM OVERVIEW · SINCE {formatTeamDate(team.createdAt)}
            </p>

            <h1 className="mt-4 text-4xl font-bold tracking-tight text-[#19192f]">
              {team.name}
            </h1>

            <p className="mt-3 max-w-3xl text-lg text-[#55556e]">
              {team.description || "This team does not have a description yet."}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap gap-3">
            <Link
              to={`/app/teams/${team.id}/members`}
              className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-bold text-[#19192f] hover:bg-gray-50"
            >
              <UsersRound size={17} />
              View members
            </Link>

            {team.role === "OWNER" && (
              <button
                type="button"
                onClick={openEditModal}
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#ff6836] px-4 py-2.5 text-sm font-bold text-[#19192f] hover:bg-[#f45a27]"
              >
                <Pencil size={16} />
                Edit team
              </button>
            )}
          </div>
        </div>
      </header>

      <section aria-labelledby="team-details-title" className="mt-8">
        <div className="mb-4 flex items-center gap-3">
          <span className="font-mono text-xs text-[#e44912]">01</span>
          <h2 id="team-details-title" className="text-lg font-bold text-[#19192f]">
            Team details
          </h2>
        </div>

        <div className="grid overflow-hidden rounded-xl border border-gray-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-gray-200">
          <DetailItem
            icon={UsersRound}
            label="Members"
            value={`${team.memberCount} ${team.memberCount === 1 ? "person" : "people"}`}
          />
          <DetailItem
            icon={ShieldCheck}
            label="Your role"
            value={team.role}
            role={team.role}
          />
          <DetailItem
            icon={CalendarDays}
            label="Joined"
            value={formatTeamDate(team.joinedAt)}
          />
        </div>
      </section>

      <section className="mt-8 rounded-xl border border-gray-200 bg-white p-6">
        <p className="font-mono text-xs tracking-[0.16em] text-[#55556e]">
          MEMBERS
        </p>
        <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-bold text-[#19192f]">
              People in this team
            </h2>
            <p className="mt-1 text-sm text-[#55556e]">
              View members and manage their roles based on your permissions.
            </p>
          </div>
          <Link
            to={`/app/teams/${team.id}/members`}
            className="text-sm font-bold text-[#c53c08] hover:text-[#9f3006]"
          >
            Open members →
          </Link>
        </div>
      </section>

      <TeamManagement
        teamId={team.id}
        teamName={team.name}
        role={team.role}
      />

      {isEditOpen && (
        <TeamFormModal
          title="Edit team"
          submitLabel="Save changes"
          pendingLabel="Saving..."
          initialValues={{
            name: team.name,
            description: team.description ?? "",
          }}
          isSubmitting={updateTeam.isPending}
          error={updateTeam.error instanceof Error ? updateTeam.error.message : undefined}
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
};

function DetailItem({ icon: Icon, label, value, role }: DetailItemProps) {
  return (
    <div className="p-6">
      <div className="flex items-center gap-2 text-[#55556e]">
        <Icon size={17} strokeWidth={1.8} />
        <span className="text-sm">{label}</span>
      </div>
      {role ? (
        <span
          className={`mt-3 inline-block rounded-md border px-2.5 py-1 font-mono text-[11px] ${getTeamRoleStyle(role)}`}
        >
          {value}
        </span>
      ) : (
        <p className="mt-3 font-bold text-[#19192f]">{value}</p>
      )}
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
