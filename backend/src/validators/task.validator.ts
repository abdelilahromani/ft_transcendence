import { z } from "zod";

export const taskStatusEnum = ["TODO", "IN_PROGRESS", "DONE"] as const;

export const createTaskSchema = z.object({
  title: z.string().min(1).max(100),
  description: z.string().max(1000).optional(),
  status: z.enum(taskStatusEnum).optional(),
  deadline: z.iso.datetime().optional(),
  teamId: z.string().min(1),
  assigneeId: z.string().min(1).optional(),
});

export type CreateTaskInput = z.infer<typeof createTaskSchema> & {
  createdById: string;
};

export const updateTaskSchema = z.object({
  title: z.string().min(1).max(100).optional(),
  description: z.string().max(1000).optional(),
  status: z.enum(["TODO", "IN_PROGRESS", "DONE"] as const).optional(),
  deadline: z.iso.datetime().optional(),
  teamId: z.string().min(1).optional(),
  assigneeId: z.string().min(1).optional(),
});

export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

export const taskQuerySchema = z.object({
  status: z.enum(taskStatusEnum).optional(),
});
export type TasksQueryInput = z.infer<typeof taskQuerySchema>;
