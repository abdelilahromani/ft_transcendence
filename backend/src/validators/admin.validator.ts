import { z } from "zod";
import { GlobalRole } from "../generated/prisma/enums";
import { registerSchema } from "./auth.validator";

export const adminUserIdValidator = z.uuid();

export const updateAdminUserValidator = z
  .strictObject({
    ...registerSchema.pick({ username: true, email: true }).partial().shape,
    globalRole: z
      .enum([
        GlobalRole.ADMIN,
        GlobalRole.USER,
        GlobalRole.MODERATOR,
        GlobalRole.GUEST,
      ])
      .optional(),
  })
  .refine(
    (data) =>
      data.username !== undefined ||
      data.email !== undefined ||
      data.globalRole !== undefined,
    { error: "At least one field is required" },
  );

export type UpdateAdminUserInput = z.infer<typeof updateAdminUserValidator>;
