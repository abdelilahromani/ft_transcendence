import { ConversationType } from "../generated/prisma/enums";
import { Prisma } from "../generated/prisma/client";
import { prisma } from "../utils/prisma";
import type {
  CreateDirectConversationInput,
  CreateTeamConversationInput,
} from "../validators/conversation.validator";
import {
  TeamAccessDeniedError,
  TeamNotFoundError,
} from "./team.service";
import { getTeamAccessContext } from "./team-permission.service";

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
  const conversations = await prisma.conversation.findMany({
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
            OR: [
              { adminId: userId },
              { members: { some: { userId } } },
            ],
          },
        },
      ],
    },
    orderBy: {
      updatedAt: "desc",
    },
    include: {
      members: {
        select: {
          userId: true,
          user: {
            select: {
              id: true,
              username: true,
              avatarUrl: true,
            },
          },
        },
      },
      team: {
        select: {
          id: true,
          name: true,
        },
      },
      messages: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 1,
        select: {
          id: true,
          content: true,
          conversationId: true,
          senderId: true,
          createdAt: true,
          updatedAt: true,
          sender: {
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

  return conversations.map(({ messages, ...conversation }) => ({
    ...conversation,
    lastMessage: messages[0] ?? null,
  }));
}

function buildDirectConversationKey(userIdA: string, userIdB: string) {
  return [userIdA, userIdB].sort().join(":");
}

const directConversationInclude = {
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
} as const;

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

  const directKey = buildDirectConversationKey(
    currentUserId,
    data.recipientId,
  );

  const existingConversation = await prisma.conversation.findUnique({
    where: {
      directKey,
    },
    include: directConversationInclude,
  });

  if (existingConversation) {
    return {
      conversation: existingConversation,
      created: false,
    };
  }

  try {
    const conversation = await prisma.conversation.create({
      data: {
        type: ConversationType.DIRECT,
        directKey,
        members: {
          create: participantIds.map((userId) => ({
            userId,
          })),
        },
      },
      include: directConversationInclude,
    });

    return {
      conversation,
      created: true,
    };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const conversation = await prisma.conversation.findUnique({
        where: { directKey },
        include: directConversationInclude,
      });

      if (conversation) {
        return {
          conversation,
          created: false,
        };
      }
    }

    throw error;
  }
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
      conversation: true,
    },
  });

  if (!team) {
    throw new TeamNotFoundError();
  }

  const access = await getTeamAccessContext(team.id, currentUserId);

  if (!access?.canAccess) {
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
