import { z } from "zod";

export const teamIdValidator = z.string().uuid();
export const teamMemberIdValidator = z.string().uuid();

export const addTeamMemberValidator = z.union([
  z.object({ username: z.string().trim().min(1) }).strict(),
  z.object({ email: z.string().trim().email() }).strict(),
]);

export const updateTeamMemberRoleValidator = z
  .object({
    role: z.enum(["MANAGER", "MEMBER"]),
  })
  .strict();

export const transferTeamOwnershipValidator = z
  .object({
    userId: teamMemberIdValidator,
  })
  .strict();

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
export type AddTeamMemberInput = z.infer<typeof addTeamMemberValidator>;
export type UpdateTeamMemberRoleInput = z.infer<
  typeof updateTeamMemberRoleValidator
>;
export type TransferTeamOwnershipInput = z.infer<
  typeof transferTeamOwnershipValidator
>;
