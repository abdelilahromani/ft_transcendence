import { z } from "zod";

export const taskStatusEnum = ["TODO", "IN_PROGRESS", "DONE"] as const;

// create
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

// update
export const updateTaskSchema = z.object({
  title: z.string().min(1).max(100).optional(),
  description: z.string().max(1000).optional(),
  status: z.enum(["TODO", "IN_PROGRESS", "DONE"] as const).optional(),
  deadline: z.iso.datetime().optional(),
  teamId: z.string().min(1).optional(),
  assigneeId: z.string().min(1).optional(),
});

export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

// search queries
export const taskQuerySchema = z.object({
  status: z.enum(taskStatusEnum).optional(),
  teamId: z.string().min(1).optional(),
  assigneeId: z.string().min(1).optional(),
  deadlineFrom: z.iso.datetime().optional(),
  deadlineTo: z.iso.datetime().optional(),
  search: z.string().min(1).optional(),
  sort: z
    .enum(["deadline", "createdAt", "updatedAt", "title"] as const)
    .optional(),
  order: z.enum(["asc", "desc"] as const).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export type TasksQueryInput = z.infer<typeof taskQuerySchema>;
