import { z } from "zod";

export const updateProfileSchema = z.object({
  username: z
    .string()
    .min(3)
    .max(30)
    .refine((username) => !/\s/u.test(username), {
      error: "Username cannot contain whitespace",
    }),
});

export const platformUsersQueryValidator = z.strictObject({
  search: z.string().trim().max(50).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const deleteAccountSchema = z.strictObject({
  confirmation: z.literal("DELETE", {
    error: "Type DELETE to confirm account deletion",
  }),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type PlatformUsersQuery = z.infer<typeof platformUsersQueryValidator>;
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;
