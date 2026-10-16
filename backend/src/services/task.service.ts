import { prisma } from "../utils/prisma";
import type {
  CreateTaskInput,
  TasksQueryInput,
  UpdateTaskInput,
} from "../validators/task.validator";

async function isTeamMember(userId: string, teamId: string) {
  const membership = await prisma.teamMember.findUnique({
    where: {
      teamId_userId: {
        teamId,
        userId,
      },
    },
  });

  return membership !== null;
}

async function getAccessibleTask(id: string, userId: string) {
  return prisma.task.findFirst({
    where: {
      id,
      team: {
        members: {
          some: {
            userId,
          },
        },
      },
    },
  });
}

export async function createTaskService(userId: string, data: CreateTaskInput) {
  const hasAccess = await isTeamMember(userId, data.teamId);

  if (!hasAccess) {
    return {
      success: false as const,
      reason: "NO_TEAM_ACCESS" as const,
    };
  }

  if (data.assigneeId) {
    const assigneeIsMember = await isTeamMember(data.assigneeId, data.teamId);

    if (!assigneeIsMember) {
      return {
        success: false as const,
        reason: "INVALID_ASSIGNEE" as const,
      };
    }
  }

  const task = await prisma.task.create({
    data: {
      title: data.title,
      description: data.description,
      status: data.status ?? "TODO",
      deadline: data.deadline ? new Date(data.deadline) : null,
      teamId: data.teamId,
      assigneeId: data.assigneeId ?? null,
      createdById: userId,
    },
  });

  return {
    success: true as const,
    task,
  };
}

export async function getTasksService(userId: string, query: TasksQueryInput) {
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;
  const skip = (page - 1) * limit;

  const where = {
    team: {
      members: {
        some: {
          userId,
        },
      },
    },
    status: query.status,
    teamId: query.teamId,
    assigneeId: query.assigneeId,
    deadline: {
      gte: query.deadlineFrom ? new Date(query.deadlineFrom) : undefined,
      lte: query.deadlineTo ? new Date(query.deadlineTo) : undefined,
    },
    OR: query.search
      ? [
          {
            title: {
              contains: query.search,
              mode: "insensitive" as const,
            },
          },
          {
            description: {
              contains: query.search,
              mode: "insensitive" as const,
            },
          },
        ]
      : undefined,
  };

  const [tasks, total] = await Promise.all([
    prisma.task.findMany({
      where,
      orderBy: query.sort
        ? {
            [query.sort]: query.order ?? "asc",
          }
        : undefined,
      skip,
      take: limit,
    }),
    prisma.task.count({
      where,
    }),
  ]);

  return {
    tasks,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function getTaskService(id: string, userId: string) {
  const task = await getAccessibleTask(id, userId);

  if (!task) {
    return {
      success: false as const,
      reason: "NOT_FOUND" as const,
    };
  }

  return {
    success: true as const,
    task,
  };
}

export async function updateTaskService(
  id: string,
  userId: string,
  data: UpdateTaskInput,
) {
  const existingTask = await getAccessibleTask(id, userId);

  if (!existingTask) {
    return {
      success: false as const,
      reason: "NOT_FOUND" as const,
    };
  }

  const targetTeamId = data.teamId ?? existingTask.teamId;

  if (data.teamId && data.teamId !== existingTask.teamId) {
    const hasAccess = await isTeamMember(userId, data.teamId);

    if (!hasAccess) {
      return {
        success: false as const,
        reason: "NO_TEAM_ACCESS" as const,
      };
    }
  }

  const targetAssigneeId = data.assigneeId ?? existingTask.assigneeId;

  if (targetAssigneeId) {
    const assigneeIsMember = await isTeamMember(targetAssigneeId, targetTeamId);

    if (!assigneeIsMember) {
      return {
        success: false as const,
        reason: "INVALID_ASSIGNEE" as const,
      };
    }
  }

  // add the update permission check here when B finishes.

  const task = await prisma.task.update({
    where: {
      id,
    },
    data: {
      ...data,
      deadline: data.deadline ? new Date(data.deadline) : undefined,
    },
  });

  return {
    success: true as const,
    task,
  };
}

export async function deleteTaskService(id: string, userId: string) {
  const existingTask = await getAccessibleTask(id, userId);

  if (!existingTask) {
    return {
      success: false as const,
      reason: "NOT_FOUND" as const,
    };
  }

  // add the update permission check here when B finishes.

  await prisma.task.delete({
    where: {
      id,
    },
  });

  return {
    success: true as const,
  };
}
