import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { RequestStatus } from "../src/generated/prisma/enums";
import { getAcceptedFriendIds } from "../src/services/presence.service";
import { prisma } from "../src/utils/prisma";

test("presence service returns accepted friends in both directions", async () => {
  const suffix = randomUUID().slice(0, 8);
  const users = await Promise.all(
    ["current", "requested", "requestor", "waiting"].map((name) =>
      prisma.user.create({
        data: {
          username: `${name}_${suffix}`,
          email: `${name}_${suffix}@test.local`,
        },
        select: { id: true },
      }),
    ),
  );
  const [currentUser, requestedFriend, requestorFriend, waitingUser] = users;
  const userIds = users.map((user) => user.id);

  try {
    await prisma.friendship.createMany({
      data: [
        {
          requestorId: currentUser.id,
          receiverId: requestedFriend.id,
          status: RequestStatus.ACCEPTED,
        },
        {
          requestorId: requestorFriend.id,
          receiverId: currentUser.id,
          status: RequestStatus.ACCEPTED,
        },
        {
          requestorId: currentUser.id,
          receiverId: waitingUser.id,
          status: RequestStatus.WAITING,
        },
      ],
    });

    const friendIds = await getAcceptedFriendIds(currentUser.id);

    assert.deepEqual(
      new Set(friendIds),
      new Set([requestedFriend.id, requestorFriend.id]),
    );
  } finally {
    await prisma.friendship.deleteMany({
      where: {
        OR: [
          { requestorId: { in: userIds } },
          { receiverId: { in: userIds } },
        ],
      },
    });
    await prisma.user.deleteMany({
      where: { id: { in: userIds } },
    });
    await prisma.$disconnect();
  }
});
