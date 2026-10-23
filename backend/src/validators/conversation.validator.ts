import { z } from "zod";
import { teamIdValidator } from "./team.validator";

export const createDirectConversationValidator = z
  .object({
    recipientId: z.string().uuid(),
  })
  .strict();

export type CreateDirectConversationInput = z.infer<
  typeof createDirectConversationValidator
>;

export const createTeamConversationValidator = z
  .object({
    teamId: teamIdValidator,
  })
  .strict();

export type CreateTeamConversationInput = z.infer<
  typeof createTeamConversationValidator
>;
