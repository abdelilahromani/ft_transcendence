import { z } from "zod";

export const teamInvitationIdValidator = z.uuid();

export const sendTeamInvitationValidator = z.strictObject({
  inviteeId: z.uuid(),
});

// These actions currently take only the invitation ID from the route.
export const acceptTeamInvitationValidator = teamInvitationIdValidator;
export const refuseTeamInvitationValidator = teamInvitationIdValidator;
export const resendTeamInvitationValidator = teamInvitationIdValidator;

export type TeamInvitationIdInput = z.infer<
  typeof teamInvitationIdValidator
>;
export type SendTeamInvitationInput = z.infer<
  typeof sendTeamInvitationValidator
>;
export type AcceptTeamInvitationInput = z.infer<
  typeof acceptTeamInvitationValidator
>;
export type RefuseTeamInvitationInput = z.infer<
  typeof refuseTeamInvitationValidator
>;
export type ResendTeamInvitationInput = z.infer<
  typeof resendTeamInvitationValidator
>;
