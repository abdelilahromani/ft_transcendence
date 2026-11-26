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

async function canManageTasks(userId: string, teamId: string) {
  const membership = await prisma.teamMember.findUnique({
    where: {
      teamId_userId: {
        teamId,
        userId,
      },
    },
  });

  return membership?.role === "OWNER" || membership?.role === "MANAGER";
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
    include: {
      team: {
        select: {
          id: true,
          name: true,
        },
      },
      assignee: {
        select: {
          id: true,
          username: true,
          avatarUrl: true,
        },
      },
    },
  });
}

export async function createTaskService(userId: string, data: CreateTaskInput) {
  const canManage = await canManageTasks(userId, data.teamId);

  if (!canManage) {
    return {
      success: false as const,
      reason: "NO_TASK_PERMISSION" as const,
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

  const [tasks, total, memberships] = await Promise.all([
    prisma.task.findMany({
      where,
      orderBy: query.sort
        ? { [query.sort]: query.order ?? "asc" }
        : { createdAt: "desc" },
      skip,
      take: limit,
      include: {
        team: {
          select: {
            id: true,
            name: true,
          },
        },
        assignee: {
          select: {
            id: true,
            username: true,
            avatarUrl: true,
          },
        },
      },
    }),
    prisma.task.count({ where }),
    prisma.teamMember.findMany({
      where: { userId },
      select: {
        role: true,
        team: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    }),
  ]);

  const teams = memberships.map((member) => ({
    id: member.team.id,
    name: member.team.name,
    role: member.role,
  }));

  const assignees = await prisma.user.findMany({
    where: {
      memberships: {
        some: {
          teamId: {
            in: teams.map((team) => team.id),
          },
        },
      },
    },
    select: {
      id: true,
      username: true,
      avatarUrl: true,
      memberships: {
        where: {
          teamId: { in: teams.map((team) => team.id) },
        },
        select: {
          teamId: true,
        },
      },
    },
    orderBy: {
      username: "asc",
    },
  });

  return {
    tasks,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
    filters: {
      teams,
      assignees,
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

  const canManage = await canManageTasks(userId, existingTask.teamId);
  const isAssignee = existingTask.assigneeId === userId;
  const onlyStatusUpdate =
    Object.keys(data).length === 1 && data.status !== undefined;

  const isAssigneeUpdateCase = isAssignee && onlyStatusUpdate;

  if (!canManage && !isAssigneeUpdateCase) {
    return {
      success: false as const,
      reason: "NO_TASK_PERMISSION" as const,
    };
  }

  const targetAssigneeId =
    data.assigneeId === undefined ? existingTask.assigneeId : data.assigneeId;

  if (targetAssigneeId) {
    const assigneeIsMember = await isTeamMember(
      targetAssigneeId,
      existingTask.teamId,
    );

    if (!assigneeIsMember) {
      return {
        success: false as const,
        reason: "INVALID_ASSIGNEE" as const,
      };
    }
  }

  const task = await prisma.task.update({
    where: { id },
    data: {
      title: data.title,
      description: data.description,
      status: data.status,
      deadline:
        data.deadline === undefined
          ? undefined
          : data.deadline === null
            ? null
            : new Date(data.deadline),
      assigneeId: data.assigneeId,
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

  const canManage = await canManageTasks(userId, existingTask.teamId);

  if (!canManage) {
    return {
      success: false as const,
      reason: "NO_TASK_PERMISSION" as const,
    };
  }

  const task = await prisma.task.delete({
    where: {
      id,
    },
  });

  return {
    success: true as const,
    task,
  };
}
