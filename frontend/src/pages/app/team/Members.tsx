import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import ConfirmModal from "../../../components/teams/ConfirmModal";
import InviteMemberModal from "../../../components/teams/InviteMemberModal";
import MemberRow from "../../../components/teams/MemberRow";
import TeamInvitationDashboard from "../../../components/teams/TeamInvitationDashboard";
import TeamPageHeader from "../../../components/teams/TeamPageHeader";
import {
  useRemoveTeamMember,
  useTeam,
  useTeamMembers,
  useUpdateTeamMemberRole,
} from "../../../hooks/useTeams";
import {
  useSendTeamInvitation,
  useTeamInvitations,
} from "../../../hooks/useTeamInvitations";
import type {
  TeamMember,
  TeamRole,
} from "../../../types/team";
import type { SendTeamInvitationInput } from "../../../types/teamInvitation";
import {
  getApiErrorMessage,
  getApiFieldError,
} from "../../../utils/apiClient";

export default function TeamMembers() {
  const { teamId = "" } = useParams();
  const teamQuery = useTeam(teamId);
  const membersQuery = useTeamMembers(teamId);
  const team = teamQuery.data;
  const canInvite = team?.permissions.canInvite ?? false;
  const canManageInvitations = team?.permissions.canManageInvitations ?? false;
  const invitationsQuery = useTeamInvitations(
    teamId,
    canManageInvitations,
  );
  const sendInvitation = useSendTeamInvitation(teamId);
  const updateRole = useUpdateTeamMemberRole(teamId);
  const removeMember = useRemoveTeamMember(teamId);
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState<TeamMember | null>(null);

  const members = membersQuery.data ?? [];
  const invitations = invitationsQuery.data ?? [];
  const pendingInviteeIds = invitations
    .filter((invitation) => invitation.status === "PENDING")
    .map((invitation) => invitation.inviteeId);
  const unavailableUserIds = [
    ...(team ? [team.admin.userId] : []),
    ...members.map((member) => member.userId),
    ...pendingInviteeIds,
  ];
  const isPending = teamQuery.isPending || membersQuery.isPending;
  const isError = teamQuery.isError || membersQuery.isError;
  const error = teamQuery.error ?? membersQuery.error;

  function openInviteModal() {
    if (!canInvite) {
      return;
    }

    sendInvitation.reset();
    setIsInviteOpen(true);
  }

  function closeInviteModal() {
    sendInvitation.reset();
    setIsInviteOpen(false);
  }

  async function handleSendInvitation(data: SendTeamInvitationInput) {
    await sendInvitation.mutateAsync(data);
    closeInviteModal();
  }

  async function handleRoleChange(
    member: TeamMember,
    role: TeamRole,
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
      <TeamPageHeader
        team={team}
        sectionLabel="Team members"
        title="Members"
        description={`${members.length + 1} ${
          members.length + 1 === 1 ? "person belongs" : "people belong"
        } to this team.`}
      />

      <section aria-labelledby="team-members-title" className="mt-8">
        <h2
          id="team-members-title"
          className="mb-4 text-lg font-bold text-[#19192f]"
        >
          Team members
        </h2>

        <div className="divide-y divide-gray-200 rounded-xl border border-gray-200 bg-white">
          <MemberRow
            member={{
              ...team.admin,
              role: "ADMIN",
              joinedAt: team.createdAt,
            }}
            canChangeRole={false}
            canRemove={false}
            isChangingRole={false}
            isRemoving={false}
          />

          {members.map((member) => (
            <MemberRow
              key={member.userId}
              member={member}
              canChangeRole={team.permissions.canAssignRoles}
              canRemove={canRemoveMember(
                team.permissions.canRemoveMembers,
                team.isTeamAdmin,
                team.role,
                member.role,
              )}
              isChangingRole={
                updateRole.isPending &&
                updateRole.variables?.userId === member.userId
              }
              isRemoving={
                removeMember.isPending && memberToRemove?.userId === member.userId
              }
              roleError={
                updateRole.isError &&
                updateRole.variables?.userId === member.userId
                  ? getApiFieldError(updateRole.error, "role") ??
                    getApiErrorMessage(
                      updateRole.error,
                      "Could not update this member's role.",
                    )
                  : undefined
              }
              onRoleChange={(role) => void handleRoleChange(member, role)}
              onRemove={() => openRemoveModal(member)}
            />
          ))}
        </div>
      </section>

      {canManageInvitations && (
        <TeamInvitationDashboard
          teamId={teamId}
          invitations={invitations}
          isPending={invitationsQuery.isPending}
          isError={invitationsQuery.isError}
          error={invitationsQuery.error}
          canInvite={canInvite}
          onRetry={() => void invitationsQuery.refetch()}
          onInvite={openInviteModal}
        />
      )}

      {isInviteOpen && canInvite && (
        <InviteMemberModal
          excludedUserIds={unavailableUserIds}
          isSubmitting={sendInvitation.isPending}
          onClose={closeInviteModal}
          onSubmit={handleSendInvitation}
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

function canRemoveMember(
  canRemoveMembers: boolean,
  isTeamAdmin: boolean,
  currentRole: TeamRole | null,
  memberRole: TeamRole,
) {
  if (!canRemoveMembers) {
    return false;
  }

  return isTeamAdmin || (currentRole === "MANAGER" && memberRole === "MEMBER");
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
