import { useState } from "react";
import { ArrowLeft, UserPlus, UsersRound } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import ConfirmModal from "../../../components/teams/ConfirmModal";
import InviteMemberModal from "../../../components/teams/InviteMemberModal";
import MemberRow from "../../../components/teams/MemberRow";
import {
  useAddTeamMember,
  useRemoveTeamMember,
  useTeam,
  useTeamMembers,
  useUpdateTeamMemberRole,
} from "../../../hooks/useTeams";
import type {
  AddTeamMemberInput,
  TeamMember,
  TeamRole,
} from "../../../types/team";

export default function TeamMembers() {
  const { teamId = "" } = useParams();
  const teamQuery = useTeam(teamId);
  const membersQuery = useTeamMembers(teamId);
  const addMember = useAddTeamMember(teamId);
  const updateRole = useUpdateTeamMemberRole(teamId);
  const removeMember = useRemoveTeamMember(teamId);
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState<TeamMember | null>(null);

  const team = teamQuery.data;
  const members = membersQuery.data ?? [];
  const canAddMembers = team?.role === "OWNER" || team?.role === "MANAGER";
  const isPending = teamQuery.isPending || membersQuery.isPending;
  const isError = teamQuery.isError || membersQuery.isError;
  const error = teamQuery.error ?? membersQuery.error;

  function openInviteModal() {
    addMember.reset();
    setIsInviteOpen(true);
  }

  function closeInviteModal() {
    addMember.reset();
    setIsInviteOpen(false);
  }

  async function handleAddMember(data: AddTeamMemberInput) {
    await addMember.mutateAsync(data);
    closeInviteModal();
  }

  async function handleRoleChange(
    member: TeamMember,
    role: Exclude<TeamRole, "OWNER">,
  ) {
    updateRole.reset();
    try {
      await updateRole.mutateAsync({
        userId: member.userId,
        data: { role },
      });
    } catch {
      return;
    }
  }

  function openRemoveModal(member: TeamMember) {
    removeMember.reset();
    setMemberToRemove(member);
  }

  function closeRemoveModal() {
    removeMember.reset();
    setMemberToRemove(null);
  }

  async function handleRemoveMember() {
    if (!memberToRemove) {
      return;
    }

    try {
      await removeMember.mutateAsync(memberToRemove.userId);
      closeRemoveModal();
    } catch {
      return;
    }
  }

  if (isPending) {
    return <MembersLoading />;
  }

  if (isError || !team) {
    return (
      <div className="mx-auto max-w-6xl px-8 py-10">
        <Link
          to={`/app/teams/${teamId}`}
          className="inline-flex items-center gap-2 text-sm font-bold text-[#55556e] hover:text-[#19192f]"
        >
          <ArrowLeft size={16} />
          Back to team
        </Link>
        <div className="mt-8 rounded-xl border border-gray-200 bg-white p-10 text-center">
          <h1 className="text-xl font-bold text-[#19192f]">
            Could not load members
          </h1>
          <p className="mt-2 text-sm text-[#55556e]">
            {error instanceof Error ? error.message : "Try again in a moment."}
          </p>
          <button
            type="button"
            onClick={() =>
              void Promise.all([teamQuery.refetch(), membersQuery.refetch()])
            }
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
      <header className="flex flex-col gap-6 border-b border-gray-200 pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link
            to={`/app/teams/${team.id}`}
            className="inline-flex items-center gap-2 font-mono text-xs tracking-[0.16em] text-[#55556e] hover:text-[#19192f]"
          >
            <ArrowLeft size={14} />
            {team.name.toUpperCase()}
          </Link>
          <h1 className="mt-4 text-4xl font-bold tracking-tight text-[#19192f]">
            Members
          </h1>
          <p className="mt-3 text-lg text-[#55556e]">
            {members.length} {members.length === 1 ? "person belongs" : "people belong"} to this team.
          </p>
        </div>

        {canAddMembers && (
          <button
            type="button"
            onClick={openInviteModal}
            className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#ff6836] px-5 py-3 text-sm font-bold text-[#19192f] hover:bg-[#f45a27]"
          >
            <UserPlus size={18} />
            Add member
          </button>
        )}
      </header>

      <section aria-label="Team members" className="mt-8">
        {updateRole.isError && (
          <p role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {updateRole.error instanceof Error
              ? updateRole.error.message
              : "Could not update this member's role."}
          </p>
        )}

        {members.length === 0 ? (
          <div className="rounded-xl border border-gray-200 bg-white py-14 text-center">
            <UsersRound className="mx-auto text-gray-400" size={28} />
            <h2 className="mt-4 font-bold text-[#19192f]">No members found</h2>
          </div>
        ) : (
          <div className="divide-y divide-gray-200 overflow-hidden rounded-xl border border-gray-200 bg-white">
            {members.map((member) => (
              <MemberRow
                key={member.userId}
                member={member}
                canChangeRole={team.role === "OWNER" && member.role !== "OWNER"}
                canRemove={canRemoveMember(team.role, member.role)}
                isChangingRole={
                  updateRole.isPending &&
                  updateRole.variables?.userId === member.userId
                }
                isRemoving={
                  removeMember.isPending && memberToRemove?.userId === member.userId
                }
                onRoleChange={(role) => void handleRoleChange(member, role)}
                onRemove={() => openRemoveModal(member)}
              />
            ))}
          </div>
        )}
      </section>

      {isInviteOpen && (
        <InviteMemberModal
          isSubmitting={addMember.isPending}
          error={addMember.error instanceof Error ? addMember.error.message : undefined}
          onClose={closeInviteModal}
          onSubmit={handleAddMember}
        />
      )}

      {memberToRemove && (
        <ConfirmModal
          title={`Remove ${memberToRemove.username}?`}
          description="This person will lose access to the team and its shared work."
          confirmLabel="Remove member"
          pendingLabel="Removing..."
          isPending={removeMember.isPending}
          error={
            removeMember.error instanceof Error
              ? removeMember.error.message
              : undefined
          }
          onClose={closeRemoveModal}
          onConfirm={() => void handleRemoveMember()}
        />
      )}
    </div>
  );
}

function canRemoveMember(currentRole: TeamRole, memberRole: TeamRole) {
  if (memberRole === "OWNER") {
    return false;
  }

  if (currentRole === "OWNER") {
    return true;
  }

  return currentRole === "MANAGER" && memberRole === "MEMBER";
}

function MembersLoading() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse px-8 py-10">
      <div className="h-4 w-36 rounded bg-gray-200" />
      <div className="mt-5 h-10 w-56 rounded bg-gray-200" />
      <div className="mt-10 space-y-px overflow-hidden rounded-xl border border-gray-200 bg-gray-200">
        {[1, 2, 3].map((item) => (
          <div key={item} className="h-20 bg-white p-4">
            <div className="h-11 w-11 rounded-full bg-gray-200" />
          </div>
        ))}
      </div>
    </div>
  );
}
