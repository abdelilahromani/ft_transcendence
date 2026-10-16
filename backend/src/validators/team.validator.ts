import { z } from "zod";

export const teamIdValidator = z.string().uuid();

export const createTeamValidator = z
  .object({
    name: z.string().trim().min(1).max(100),
    description: z.string().trim().max(500).optional(),
  })
  .strict();

export type CreateTeamInput = z.infer<typeof createTeamValidator>;
