import { z } from "zod";

export const conversationIdValidator = z.string().uuid();

export const createMessageValidator = z
  .object({
    content: z.string().trim().min(1).max(2000),
  })
  .strict();

export const messageHistoryQueryValidator = z
  .object({
    cursor: z.string().uuid().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();

export type CreateMessageInput = z.infer<typeof createMessageValidator>;
export type MessageHistoryQuery = z.infer<
  typeof messageHistoryQueryValidator
>;
