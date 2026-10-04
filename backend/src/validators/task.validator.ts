import { z } from "zod";

export const createTaskSchema = z.object({
  title: z.string().min(1).max(100),
  description: z.string().max(1000).optional(),
  status: z.enum(["TODO", "IN_PROGRESS", "DONE"]).optional(),
  deadline: z.iso.datetime().optional(),
  teamId: z.string().min(1),
  assigneeId: z.string().min(1).optional(),
});
