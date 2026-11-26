import { Router } from "express";
import {
  acceptTeamInvitation,
  cancelTeamInvitation,
  getMyTeamInvitations,
  refuseTeamInvitation,
  resendTeamInvitation,
} from "../controllers/team-invitation.controller";
import { loadCurrentUser } from "../middleware/load-current-user";
import { requireAuth } from "../middleware/require-auth";

const router = Router();

router.use(requireAuth, loadCurrentUser);

router.get("/me", getMyTeamInvitations);
router.patch("/:invitationId/accept", acceptTeamInvitation);
router.patch("/:invitationId/refuse", refuseTeamInvitation);
router.patch("/:invitationId/resend", resendTeamInvitation);
router.delete("/:invitationId", cancelTeamInvitation);

export default router;
