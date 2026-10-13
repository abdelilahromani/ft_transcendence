import { TeamRole } from "../generated/prisma/enums";
import type { CreateTeamInput } from "../validators/team.validator";
import { prisma } from "../utils/prisma";

export class UserNotFoundError extends Error {
  constructor() {
    super("User not found");
    this.name = "UserNotFoundError";
  }
}

export async function getUserTeamsService(userId: string) {
  const memberships = await prisma.teamMember.findMany({
    where: { userId },
    orderBy: { joinedAt: "desc" },
    select: {
      role: true,
      joinedAt: true,
      team: {
        select: {
          id: true,
          name: true,
          description: true,
          createdById: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: { members: true },
          },
        },
      },
    },
  });

  return memberships.map(({ team, role, joinedAt }) => {
    const { _count, ...teamDetails } = team;

    return {
      ...teamDetails,
      role,
      joinedAt,
      memberCount: _count.members,
    };
  });
}

export async function createTeamService(
  userId: string,
  data: CreateTeamInput,
) {
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });

    if (!user) {
      throw new UserNotFoundError();
    }

    const team = await tx.team.create({
      data: {
        name: data.name,
        description: data.description,
        createdById: userId,
      },
      select: {
        id: true,
        name: true,
        description: true,
        createdById: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    await tx.teamMember.create({
      data: {
        teamId: team.id,
        userId,
        role: TeamRole.OWNER,
      },
    });

    return {
      ...team,
      role: TeamRole.OWNER,
    };
  });
}
