import { z } from "zod";

export const conversationIdValidator = z.string().uuid();

export const createMessageValidator = z
  .object({
    content: z.string().trim().min(1).max(2000),
  })
  .strict();

export type CreateMessageInput = z.infer<typeof createMessageValidator>;
