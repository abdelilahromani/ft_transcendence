import { z } from "zod";

export const conversationIdValidator = z.uuid();

export const createMessageValidator = z.strictObject({
  content: z.string().trim().min(1).max(2000),
});

export const messageHistoryQueryValidator = z.strictObject({
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export type CreateMessageInput = z.infer<typeof createMessageValidator>;
export type MessageHistoryQuery = z.infer<typeof messageHistoryQueryValidator>;
