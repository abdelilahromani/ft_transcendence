import { prisma } from "../utils/prisma";

export type SocketMemberships = {
  teamIds: string[];
  conversationIds: string[];
};

export async function getSocketMembershipsService(
  userId: string,
): Promise<SocketMemberships> {
  const [teams, conversationMemberships] =
    await Promise.all([
      prisma.team.findMany({
        where: {
          OR: [
            { adminId: userId },
            { members: { some: { userId } } },
          ],
        },
        select: {
          id: true,
          conversation: {
            select: {
              id: true,
            },
          },
        },
      }),

      prisma.conversationMember.findMany({
        where: { userId },
        select: {
          conversationId: true,
        },
      }),
    ]);

  const teamIds = teams.map((team) => team.id);

  const directConversationIds = conversationMemberships.map(
    (membership) => membership.conversationId,
  );

  const teamConversationIds = teams.flatMap(
    (team) =>
      team.conversation
        ? [team.conversation.id]
        : [],
  );

  return {
    teamIds,
    conversationIds: [
      ...new Set([
        ...directConversationIds,
        ...teamConversationIds,
      ]),
    ],
  };
}
