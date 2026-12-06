import { Prisma } from "../generated/prisma/client";
import {
  TeamInvitationStatus,
  TeamRole,
} from "../generated/prisma/enums";
import type { SendTeamInvitationInput } from "../validators/team-invitation.validator";
import {
  CannotInviteYourselfError,
  InvitationAccessDeniedError,
  InvitationAlreadyExistsError,
  InvitationAlreadyPendingError,
  InvitationCannotBeDeletedError,
  InvitationNotFoundError,
  InvitationNotPendingError,
  InvitationNotRefusedError,
  UserAlreadyMemberError,
} from "../errors/team-invitation.errors";
import { prisma } from "../utils/prisma";
import {
  TeamNotFoundError,
  UserNotFoundError,
} from "./team.service";
import { getTeamAccessContext } from "./team-permission.service";
import { createNotificationService } from "./notification.service";

const teamInvitationSelect = {
  id: true,
  status: true,
  teamId: true,
  inviterId: true,
  inviteeId: true,
  createdAt: true,
  updatedAt: true,
  respondedAt: true,
  team: {
    select: {
      id: true,
      name: true,
    },
  },
  inviter: {
    select: {
      id: true,
      username: true,
      avatarUrl: true,
    },
  },
  invitee: {
    select: {
      id: true,
      username: true,
      avatarUrl: true,
    },
  },
} satisfies Prisma.TeamInvitationSelect;

async function assertCanManageTeamInvitations(
  teamId: string,
  currentUserId: string,
) {
  const access = await getTeamAccessContext(teamId, currentUserId);

  if (!access) {
    throw new TeamNotFoundError();
  }

  if (!access.permissions.canManageInvitations) {
    throw new InvitationAccessDeniedError();
  }
}

export async function sendTeamInvitationService(
  teamId: string,
  inviterId: string,
  data: SendTeamInvitationInput,
) {
  await assertCanManageTeamInvitations(teamId, inviterId);

  if (data.inviteeId === inviterId) {
    throw new CannotInviteYourselfError();
  }

  const invitee = await prisma.user.findUnique({
    where: { id: data.inviteeId },
    select: { id: true },
  });

  if (!invitee) {
    throw new UserNotFoundError();
  }

  try {
    return await prisma.$transaction(async (transaction) => {
      const existingMembership = await transaction.teamMember.findUnique({
        where: {
          teamId_userId: {
            teamId,
            userId: data.inviteeId,
          },
        },
        select: { userId: true },
      });

      if (existingMembership) {
        throw new UserAlreadyMemberError();
      }

      const existingInvitation =
        await transaction.teamInvitation.findUnique({
          where: {
            teamId_inviteeId: {
              teamId,
              inviteeId: data.inviteeId,
            },
          },
          select: {
            id: true,
            status: true,
          },
        });

      if (existingInvitation?.status === TeamInvitationStatus.PENDING) {
        throw new InvitationAlreadyPendingError();
      }

      if (existingInvitation?.status === TeamInvitationStatus.ACCEPTED) {
        await transaction.teamInvitation.delete({
          where: { id: existingInvitation.id },
        });
      } else if (existingInvitation) {
        throw new InvitationAlreadyExistsError();
      }

      return transaction.teamInvitation.create({
        data: {
          teamId,
          inviterId,
          inviteeId: data.inviteeId,
        },
        select: teamInvitationSelect,
      });
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new InvitationAlreadyPendingError();
    }

    throw error;
  }
}

export async function getTeamInvitationsService(
  teamId: string,
  currentUserId: string,
) {
  await assertCanManageTeamInvitations(teamId, currentUserId);

  return prisma.teamInvitation.findMany({
    where: { teamId },
    orderBy: { createdAt: "desc" },
    select: teamInvitationSelect,
  });
}

export async function getMyTeamInvitationsService(inviteeId: string) {
  return prisma.teamInvitation.findMany({
    where: { inviteeId },
    orderBy: { createdAt: "desc" },
    select: teamInvitationSelect,
  });
}

export async function acceptTeamInvitationService(
  invitationId: string,
  currentUserId: string,
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const invitation = await tx.teamInvitation.findUnique({
        where: { id: invitationId },
        select: {
          id: true,
          status: true,
          teamId: true,
          inviteeId: true,
        },
      });

      if (!invitation) {
        throw new InvitationNotFoundError();
      }

      if (invitation.inviteeId !== currentUserId) {
        throw new InvitationAccessDeniedError();
      }

      if (invitation.status !== TeamInvitationStatus.PENDING) {
        throw new InvitationNotPendingError();
      }

      const existingMembership = await tx.teamMember.findUnique({
        where: {
          teamId_userId: {
            teamId: invitation.teamId,
            userId: currentUserId,
          },
        },
        select: { userId: true },
      });

      if (existingMembership) {
        throw new UserAlreadyMemberError();
      }

      const statusUpdate = await tx.teamInvitation.updateMany({
        where: {
          id: invitation.id,
          inviteeId: currentUserId,
          status: TeamInvitationStatus.PENDING,
        },
        data: {
          status: TeamInvitationStatus.ACCEPTED,
          respondedAt: new Date(),
        },
      });

      if (statusUpdate.count === 0) {
        throw new InvitationNotPendingError();
      }

      await tx.teamMember.create({
        data: {
          teamId: invitation.teamId,
          userId: currentUserId,
          role: TeamRole.MEMBER,
        },
      });

      const acceptedInvitation = await tx.teamInvitation.findUniqueOrThrow({
        where: { id: invitation.id },
        select: teamInvitationSelect,
      });

      const notification = await createNotificationService(
        {
          recipientId: acceptedInvitation.inviterId,
          actorId: currentUserId,
          eventType: "TEAM_INVITATION_ACCEPTED",
          title: "Invitation accepted",
          body: `${acceptedInvitation.invitee.username} joined ${acceptedInvitation.team.name}.`,
          targetPath: `/app/teams/${acceptedInvitation.teamId}/members`,
        },
        tx,
      );

      const teamConversation = await tx.conversation.findUnique({
        where: { teamId: invitation.teamId },
        select: { id: true },
      });

      return {
        invitation: acceptedInvitation,
        conversationId: teamConversation?.id ?? null,
        notification,
      };
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new UserAlreadyMemberError();
    }

    throw error;
  }
}

export async function refuseTeamInvitationService(
  invitationId: string,
  currentUserId: string,
) {
  return prisma.$transaction(async (tx) => {
    const invitation = await tx.teamInvitation.findUnique({
      where: { id: invitationId },
      select: {
        status: true,
        inviteeId: true,
      },
    });

    if (!invitation) {
      throw new InvitationNotFoundError();
    }

    if (invitation.inviteeId !== currentUserId) {
      throw new InvitationAccessDeniedError();
    }

    if (invitation.status !== TeamInvitationStatus.PENDING) {
      throw new InvitationNotPendingError();
    }

    const statusUpdate = await tx.teamInvitation.updateMany({
      where: {
        id: invitationId,
        inviteeId: currentUserId,
        status: TeamInvitationStatus.PENDING,
      },
      data: {
        status: TeamInvitationStatus.REFUSED,
        respondedAt: new Date(),
      },
    });

    if (statusUpdate.count === 0) {
      throw new InvitationNotPendingError();
    }

    const refusedInvitation = await tx.teamInvitation.findUniqueOrThrow({
      where: { id: invitationId },
      select: teamInvitationSelect,
    });
    const notification = await createNotificationService(
      {
        recipientId: refusedInvitation.inviterId,
        actorId: currentUserId,
        eventType: "TEAM_INVITATION_REFUSED",
        title: "Invitation declined",
        body: `${refusedInvitation.invitee.username} declined the invitation to ${refusedInvitation.team.name}.`,
        targetPath: `/app/teams/${refusedInvitation.teamId}/members`,
      },
      tx,
    );

    return { ...refusedInvitation, notification };
  });
}

export async function resendTeamInvitationService(
  invitationId: string,
  currentUserId: string,
) {
  const invitation = await prisma.teamInvitation.findUnique({
    where: { id: invitationId },
    select: {
      status: true,
      teamId: true,
      inviteeId: true,
    },
  });

  if (!invitation) {
    throw new InvitationNotFoundError();
  }

  await assertCanManageTeamInvitations(
    invitation.teamId,
    currentUserId,
  );

  if (invitation.status !== TeamInvitationStatus.REFUSED) {
    throw new InvitationNotRefusedError();
  }

  const existingMembership = await prisma.teamMember.findUnique({
    where: {
      teamId_userId: {
        teamId: invitation.teamId,
        userId: invitation.inviteeId,
      },
    },
    select: { userId: true },
  });

  if (existingMembership) {
    throw new UserAlreadyMemberError();
  }

  return prisma.teamInvitation.update({
    where: { id: invitationId },
    data: {
      status: TeamInvitationStatus.PENDING,
      inviterId: currentUserId,
      respondedAt: null,
    },
    select: teamInvitationSelect,
  });
}

export async function cancelTeamInvitationService(
  invitationId: string,
  currentUserId: string,
) {
  const invitation = await prisma.teamInvitation.findUnique({
    where: { id: invitationId },
    select: {
      status: true,
      teamId: true,
      inviteeId: true,
    },
  });

  if (!invitation) {
    throw new InvitationNotFoundError();
  }

  await assertCanManageTeamInvitations(
    invitation.teamId,
    currentUserId,
  );

  if (invitation.status === TeamInvitationStatus.ACCEPTED) {
    throw new InvitationCannotBeDeletedError();
  }

  return prisma.$transaction(async (tx) => {
    const deleted = await tx.teamInvitation.deleteMany({
      where: { id: invitationId, status: { not: TeamInvitationStatus.ACCEPTED } },
    });
    if (!deleted.count) {
      const remaining = await tx.teamInvitation.findUnique({
        where: { id: invitationId },
        select: { id: true },
      });
      if (!remaining) throw new InvitationNotFoundError();
      throw new InvitationCannotBeDeletedError();
    }

    const notification = await createNotificationService(
      {
        recipientId: invitation.inviteeId,
        actorId: currentUserId,
        eventType: "TEAM_INVITATION_CANCELED",
        title: "Invitation canceled",
        body: "A team invitation sent to you was canceled.",
        targetPath: "/app/invitations",
      },
      tx,
    );

    return {
      teamId: invitation.teamId,
      inviteeId: invitation.inviteeId,
      notification,
    };
  });
}
