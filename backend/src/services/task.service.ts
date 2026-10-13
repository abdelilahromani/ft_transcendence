import { prisma } from "../utils/prisma";
import type {
  CreateTaskInput,
  TasksQueryInput,
  UpdateTaskInput,
} from "../validators/task.validator";

export async function createTaskService(data: CreateTaskInput) {
  return prisma.task.create({
    data: {
      title: data.title,
      description: data.description,
      status: data.status ?? "TODO",
      deadline: data.deadline ? new Date(data.deadline) : null,
      teamId: data.teamId,
      assigneeId: data.assigneeId ?? null,
      createdById: data.createdById,
    },
  });
}

export async function getTasksService(query: TasksQueryInput) {
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;
  const skip = (page - 1) * limit;

  const where = {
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

export async function getTaskService(id: string) {
  return prisma.task.findUnique({ where: { id } });
}

export async function updateTaskService(id: string, data: UpdateTaskInput) {
  return prisma.task.update({
    where: { id },
    data: {
      ...data,
      deadline: data.deadline ? new Date(data.deadline) : undefined,
    },
  });
}

export async function deleteTaskService(id: string) {
  return prisma.task.delete({
    where: { id },
  });
}
