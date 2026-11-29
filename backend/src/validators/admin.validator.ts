import { z } from "zod";
import { GlobalRole } from "../generated/prisma/enums";
import { registerSchema } from "./auth.validator";

export const adminUserIdValidator = z.uuid();

export const adminUsersQueryValidator = z.strictObject({
  search: z.string().trim().min(1).max(100).optional(),
  globalRole: z
    .enum([
      GlobalRole.SUPER_ADMIN,
      GlobalRole.ADMIN,
      GlobalRole.USER,
      GlobalRole.MODERATOR,
      GlobalRole.GUEST,
    ])
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z
    .enum(["createdAt", "username", "email", "globalRole"])
    .default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
});

export type AdminUsersQueryInput = z.infer<typeof adminUsersQueryValidator>;

export const updateAdminUserValidator = z
  .strictObject({
    ...registerSchema.pick({ username: true, email: true }).partial().shape,
  })
  .refine(
    (data) => data.username !== undefined || data.email !== undefined,
    { error: "At least one field is required" },
  );

export type UpdateAdminUserInput = z.infer<typeof updateAdminUserValidator>;

export const updateAdminUserRoleValidator = z.strictObject({
  globalRole: z.enum([
    GlobalRole.ADMIN,
    GlobalRole.USER,
    GlobalRole.MODERATOR,
    GlobalRole.GUEST,
  ]),
});

export type UpdateAdminUserRoleInput = z.infer<
  typeof updateAdminUserRoleValidator
>;
