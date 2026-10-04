import { prisma } from "../utils/prisma";

type CreateTaskInput = {
  title: string;
  description?: string;
  status?: "TODO" | "IN_PROGRESS" | "DONE";
  deadline?: string;
  teamId: string;
  assigneeId?: string;
  createdById: string;
};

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
