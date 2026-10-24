import { z } from "zod";
import { GlobalRole } from "../generated/prisma/enums";
import { registerSchema } from "./auth.validator";

export const adminUserIdValidator = z.string().uuid();

export const updateAdminUserValidator = registerSchema
  .pick({ username: true, email: true })
  .partial()
  .extend({
    globalRole: z
      .enum([
        GlobalRole.ADMIN,
        GlobalRole.USER,
        GlobalRole.MODERATOR,
        GlobalRole.GUEST,
      ])
      .optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.username !== undefined ||
      data.email !== undefined ||
      data.globalRole !== undefined,
    { message: "At least one field is required" },
  );

export type UpdateAdminUserInput = z.infer<
  typeof updateAdminUserValidator
>;
