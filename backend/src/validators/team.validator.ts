import { z } from "zod";

export const teamIdValidator = z.uuid();
export const teamMemberIdValidator = z.uuid();

export const addTeamMemberValidator = z.union([
  z.strictObject({ username: z.string().trim().min(1) }),
  z.strictObject({ email: z.string().trim().pipe(z.email()) }),
]);

export const updateTeamMemberRoleValidator = z.strictObject({
  role: z.enum(["MANAGER", "MEMBER"]),
});

export const transferTeamOwnershipValidator = z.strictObject({
  userId: teamMemberIdValidator,
});

export const createTeamValidator = z.strictObject({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500).optional(),
});

export const updateTeamValidator = z
  .strictObject({
    name: z.string().trim().min(1).max(100).optional(),
    description: z.string().trim().max(500).nullable().optional(),
  })
  .refine(
    (data) => data.name !== undefined || data.description !== undefined,
    { error: "At least one field is required" },
  );

export type CreateTeamInput = z.infer<typeof createTeamValidator>;
export type UpdateTeamInput = z.infer<typeof updateTeamValidator>;
export type AddTeamMemberInput = z.infer<typeof addTeamMemberValidator>;
export type UpdateTeamMemberRoleInput = z.infer<typeof updateTeamMemberRoleValidator>;
export type TransferTeamOwnershipInput = z.infer<typeof transferTeamOwnershipValidator>;
