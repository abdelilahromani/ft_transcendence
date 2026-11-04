import { ConversationType } from "../generated/prisma/enums";
import { prisma } from "../utils/prisma";
import type {
  CreateDirectConversationInput,
  CreateTeamConversationInput,
} from "../validators/conversation.validator";
import {
  TeamAccessDeniedError,
  TeamNotFoundError,
} from "./team.service";

export class DirectConversationSelfError extends Error {
  constructor() {
    super("You cannot start a conversation with yourself");
    this.name = "DirectConversationSelfError";
  }
}

export class ConversationRecipientNotFoundError extends Error {
  constructor() {
    super("Recipient not found");
    this.name = "ConversationRecipientNotFoundError";
  }
}

export async function listConversationsService(userId: string) {
  return prisma.conversation.findMany({
    where: {
      OR: [
        {
          type: ConversationType.DIRECT,
          members: {
            some: { userId },
          },
        },
        {
          type: ConversationType.TEAM,
          team: {
            members: {
              some: { userId },
            },
          },
        },
      ],
    },
    orderBy: {
      updatedAt: "desc",
    },
  });
}

export async function createDirectConversationService(
  currentUserId: string,
  data: CreateDirectConversationInput,
) {
  if (currentUserId === data.recipientId) {
    throw new DirectConversationSelfError();
  }

  const recipient = await prisma.user.findUnique({
    where: {
      id: data.recipientId,
    },
    select: {
      id: true,
    },
  });

  if (!recipient) {
    throw new ConversationRecipientNotFoundError();
  }

  const participantIds = [
    currentUserId,
    data.recipientId,
  ];

  const existingConversation =
    await prisma.conversation.findFirst({
      where: {
        type: ConversationType.DIRECT,
        AND: [
          {
            members: {
              some: { userId: currentUserId },
            },
          },
          {
            members: {
              some: { userId: data.recipientId },
            },
          },
          {
            members: {
              every: {
                userId: {
                  in: participantIds,
                },
              },
            },
          },
        ],
      },
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                username: true,
                avatarUrl: true,
              },
            },
          },
        },
      },
    });

  if (existingConversation) {
    return {
      conversation: existingConversation,
      created: false,
    };
  }

  const conversation = await prisma.conversation.create({
    data: {
      type: ConversationType.DIRECT,
      members: {
        create: participantIds.map((userId) => ({
          userId,
        })),
      },
    },
    include: {
      members: {
        include: {
          user: {
            select: {
              id: true,
              username: true,
              avatarUrl: true,
            },
          },
        },
      },
    },
  });

  return {
    conversation,
    created: true,
  };
}

export async function createTeamConversationService(
  currentUserId: string,
  data: CreateTeamConversationInput,
) {
  const team = await prisma.team.findUnique({
    where: {
      id: data.teamId,
    },
    select: {
      id: true,
      name: true,
      members: {
        where: {
          userId: currentUserId,
        },
        select: {
          userId: true,
        },
        take: 1,
      },
      conversation: true,
    },
  });

  if (!team) {
    throw new TeamNotFoundError();
  }

  if (team.members.length === 0) {
    throw new TeamAccessDeniedError();
  }

  if (team.conversation) {
    return {
      conversation: team.conversation,
      created: false,
    };
  }

  const conversation = await prisma.conversation.create({
    data: {
      type: ConversationType.TEAM,
      teamId: team.id,
      name: team.name,
    },
  });

  return {
    conversation,
    created: true,
  };
}

export async function getTeamConversationIdService(
  teamId: string,
): Promise<string | null> {
  const conversation = await prisma.conversation.findUnique({
    where: { teamId },
    select: { id: true },
  });

  return conversation?.id ?? null;
}
