import { z } from "zod";
import { AdminAccessRequestStatus } from "../generated/prisma/enums";

export const createAdminAccessRequestValidator = z.strictObject({
  reason: z.string().trim().min(1).max(1000),
});

export type CreateAdminAccessRequestBody = z.infer<
  typeof createAdminAccessRequestValidator
>;

export const adminAccessRequestListQueryValidator = z.strictObject({
  status: z
    .enum([
      AdminAccessRequestStatus.PENDING,
      AdminAccessRequestStatus.APPROVED,
      AdminAccessRequestStatus.REJECTED,
      AdminAccessRequestStatus.CANCELLED,
    ])
    .optional(),
  search: z.string().trim().min(1).max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type AdminAccessRequestListQuery = z.infer<
  typeof adminAccessRequestListQueryValidator
>;

export const adminAccessRequestIdValidator = z.uuid();

export const approveAdminAccessRequestValidator = z.strictObject({
  reviewNote: z.string().trim().min(1).max(1000).optional(),
});

export type ApproveAdminAccessRequestInput = z.infer<
  typeof approveAdminAccessRequestValidator
>;

export const rejectAdminAccessRequestValidator = z.strictObject({
  reviewNote: z.string().trim().min(1).max(1000).optional(),
});

export type RejectAdminAccessRequestInput = z.infer<
  typeof rejectAdminAccessRequestValidator
>;
