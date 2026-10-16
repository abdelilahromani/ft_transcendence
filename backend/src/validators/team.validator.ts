import { z } from "zod";

export const teamIdValidator = z.string().uuid();

export const createTeamValidator = z
  .object({
    name: z.string().trim().min(1).max(100),
    description: z.string().trim().max(500).optional(),
  })
  .strict();

export const updateTeamValidator = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    description: z.string().trim().max(500).nullable().optional(),
  })
  .strict()
  .refine(
    (data) => data.name !== undefined || data.description !== undefined,
    { message: "At least one field is required" },
  );

export type CreateTeamInput = z.infer<typeof createTeamValidator>;
export type UpdateTeamInput = z.infer<typeof updateTeamValidator>;
