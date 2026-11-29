import type { Prisma } from "../generated/prisma/client";
import {
  TeamMembershipEndReason,
  type TeamRole,
} from "../generated/prisma/enums";
import { prisma } from "../utils/prisma";

export type ActiveTeamMembershipSnapshot = {
  teamId: string;
  teamName: string;
  teamDescription: string | null;
  userId: string;
  role: TeamRole;
  joinedAt: Date;
};

export type MembershipEndDetails =
  | {
      endedReason: typeof TeamMembershipEndReason.LEFT;
      endedById?: never;
    }
  | {
      endedReason: typeof TeamMembershipEndReason.REMOVED;
      endedById: string;
    };

export class InvalidMembershipEndDetailsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidMembershipEndDetailsError";
  }
}

export async function recordEndedMembership(
  transaction: Prisma.TransactionClient,
  membership: ActiveTeamMembershipSnapshot,
  endDetails: MembershipEndDetails,
) {
  if (
    endDetails.endedReason === TeamMembershipEndReason.LEFT &&
    endDetails.endedById !== undefined
  ) {
    throw new InvalidMembershipEndDetailsError(
      "LEFT membership history cannot include an ending user",
    );
  }

  if (
    endDetails.endedReason === TeamMembershipEndReason.REMOVED &&
    !endDetails.endedById
  ) {
    throw new InvalidMembershipEndDetailsError(
      "REMOVED membership history requires an ending user",
    );
  }

  return transaction.teamMembershipHistory.create({
    data: {
      teamId: membership.teamId,
      teamName: membership.teamName,
      teamDescription: membership.teamDescription,
      userId: membership.userId,
      previousRole: membership.role,
      joinedAt: membership.joinedAt,
      endedReason: endDetails.endedReason,
      endedById:
        endDetails.endedReason === TeamMembershipEndReason.REMOVED
          ? endDetails.endedById
          : null,
    },
  });
}

export async function getTeamHistoryService(userId: string) {
  const history = await prisma.teamMembershipHistory.findMany({
    where: { userId },
    orderBy: [
      { endedAt: "desc" },
      { id: "desc" },
    ],
    select: {
      id: true,
      teamId: true,
      teamName: true,
      teamDescription: true,
      previousRole: true,
      joinedAt: true,
      endedAt: true,
      endedReason: true,
      endedBy: {
        select: {
          id: true,
          username: true,
          avatarUrl: true,
        },
      },
    },
  });

  const existingTeams = await prisma.team.findMany({
    where: {
      id: { in: [...new Set(history.map((entry) => entry.teamId))] },
    },
    select: { id: true },
  });
  const existingTeamIds = new Set(existingTeams.map((team) => team.id));

  return history.map(({
    endedBy,
    teamId,
    teamName,
    teamDescription,
    ...entry
  }) => ({
    ...entry,
    team: {
      id: teamId,
      name: teamName,
      description: teamDescription,
      isDeleted: !existingTeamIds.has(teamId),
    },
    endedBy: endedBy
      ? {
          userId: endedBy.id,
          username: endedBy.username,
          avatarUrl: endedBy.avatarUrl,
        }
      : null,
  }));
}
