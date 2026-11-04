import { RequestStatus } from "../generated/prisma/enums";
import { prisma } from "../utils/prisma";

export async function getAcceptedFriendIds(
  userId: string,
): Promise<string[]> {
  const friendships = await prisma.friendship.findMany({
    where: {
      status: RequestStatus.ACCEPTED,
      OR: [
        { requestorId: userId },
        { receiverId: userId },
      ],
    },
    select: {
      requestorId: true,
      receiverId: true,
    },
  });

  return [
    ...new Set(
      friendships.map((friendship) =>
        friendship.requestorId === userId
          ? friendship.receiverId
          : friendship.requestorId,
      ),
    ),
  ];
}
