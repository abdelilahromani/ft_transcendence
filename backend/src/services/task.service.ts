import { prisma } from "../utils/prisma";
import type {
  CreateTaskInput,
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

export async function getTasksService() {
  return prisma.task.findMany();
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
