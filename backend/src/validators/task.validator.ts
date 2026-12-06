import { z } from "zod";

export const taskStatusEnum = ["TODO", "IN_PROGRESS", "DONE"] as const;

// compare dates
const deadlineSchema = z.iso
  .datetime()
  .refine(
    (value) => value.slice(0, 10) >= new Date().toISOString().slice(0, 10),
    { message: "Deadline cannot be in the past" },
  );

export const taskIdSchema = z.uuid();

// create
export const createTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title is required")
    .max(100, "Title must be at most 100 characters"),
  description: z.string().max(1000).optional(),
  status: z.enum(taskStatusEnum).optional(),
  deadline: deadlineSchema.nullable().optional(),
  teamId: z.uuid(),
  assigneeId: z.uuid().nullable().optional(),
});

export type CreateTaskInput = z.infer<typeof createTaskSchema>;

// update
export const updateTaskSchema = z.strictObject({
  title: z
    .string()
    .trim()
    .min(1, "Title is required")
    .max(100, "Title must be at most 100 characters")
    .optional(),
  description: z.string().max(1000).optional(),
  status: z.enum(taskStatusEnum).optional(),
  deadline: deadlineSchema.nullable().optional(),
  assigneeId: z.uuid().nullable().optional(),
});

export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

// search queries
export const taskQuerySchema = z.object({
  status: z.enum(taskStatusEnum).optional(),
  teamId: z.uuid().optional(),
  assigneeId: z.uuid().optional(),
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
