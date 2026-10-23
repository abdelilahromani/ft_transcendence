import { z } from "zod";

export const createDirectConversationValidator = z
  .object({
    recipientId: z.string().uuid(),
  })
  .strict();

export type CreateDirectConversationInput = z.infer<
  typeof createDirectConversationValidator
>;