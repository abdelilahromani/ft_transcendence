import { z } from "zod";
import { teamIdValidator } from "./team.validator";

export const createDirectConversationValidator = z.strictObject({
  recipientId: z.uuid(),
});

export type CreateDirectConversationInput = z.infer<typeof createDirectConversationValidator>;

export const createTeamConversationValidator = z.strictObject({
  teamId: teamIdValidator,
});

export type CreateTeamConversationInput = z.infer<typeof createTeamConversationValidator>;
