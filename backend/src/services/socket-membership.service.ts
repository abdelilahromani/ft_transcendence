import { prisma } from "../utils/prisma";

export type SocketMemberships = {
  teamIds: string[];
  conversationIds: string[];
};

export async function getSocketMembershipsService(
  userId: string,
): Promise<SocketMemberships> {
  const [teamMemberships, conversationMemberships] =
    await Promise.all([
      prisma.teamMember.findMany({
        where: { userId },
        select: {
          teamId: true,
          team: {
            select: {
              conversation: {
                select: {
                  id: true,
                },
              },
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

  const teamIds = teamMemberships.map(
    (membership) => membership.teamId,
  );

  const directConversationIds = conversationMemberships.map(
    (membership) => membership.conversationId,
  );

  const teamConversationIds = teamMemberships.flatMap(
    (membership) =>
      membership.team.conversation
        ? [membership.team.conversation.id]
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