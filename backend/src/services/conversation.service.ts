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
          joinedAt: true,
          lastReadAt: true,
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
          createdAt: true,
          members: {
            where: { userId },
            select: { joinedAt: true },
          },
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

  return Promise.all(conversations.map(async ({ messages, ...conversation }) => {
    const ownReadRecord = conversation.members.find(
      (member) => member.userId === userId,
    );
    const readAt = ownReadRecord?.lastReadAt;
    const joinedAt = conversation.type === ConversationType.TEAM
      ? conversation.team?.members[0]?.joinedAt ??
        conversation.team?.createdAt
      : ownReadRecord?.joinedAt;
    const unreadSince = readAt && joinedAt && readAt < joinedAt
      ? joinedAt
      : readAt ?? joinedAt ?? conversation.createdAt;

    const unreadCount = await prisma.message.count({
      where: {
        conversationId: conversation.id,
        senderId: { not: userId },
        createdAt: { gt: unreadSince },
      },
    });

    const { team, ...rest } = conversation;
    return {
      ...rest,
      members: conversation.type === ConversationType.TEAM
        ? []
        : conversation.members,
      team: team ? { id: team.id, name: team.name } : null,
      lastMessage: messages[0] ?? null,
      unreadCount,
    };
  }));
}

export class ConversationMessageNotFoundError extends Error {
  constructor() {
    super("Message not found in this conversation");
    this.name = "ConversationMessageNotFoundError";
  }
}

export async function markConversationReadService(
  conversationId: string,
  userId: string,
  messageId: string,
) {
  const message = await prisma.message.findFirst({
    where: { id: messageId, conversationId },
    select: { createdAt: true },
  });

  if (!message) {
    throw new ConversationMessageNotFoundError();
  }

  // Keep the newest read point when requests from multiple tabs arrive out of order.
  await prisma.$executeRaw`
    INSERT INTO conversation_members (conversation_id, user_id, last_read_at)
    VALUES (${conversationId}::uuid, ${userId}::uuid, ${message.createdAt})
    ON CONFLICT (conversation_id, user_id)
    DO UPDATE SET last_read_at = GREATEST(
      conversation_members.last_read_at,
      EXCLUDED.last_read_at
    )
  `;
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
