import { prisma } from "../utils/prisma";

export async function getAdminUsersService() {
  return prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      username: true,
      email: true,
      avatarUrl: true,
      globalRole: true,
      createdAt: true,
    },
  });
}
