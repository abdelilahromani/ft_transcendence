import { ConversationType } from "../generated/prisma/enums";
import { prisma } from "../utils/prisma";
import type {
  CreateDirectConversationInput,
} from "../validators/conversation.validator";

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
