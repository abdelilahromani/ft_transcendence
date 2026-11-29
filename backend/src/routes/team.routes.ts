import { Router } from "express";
import {
  createTeam,
  deleteTeam,
  getTeam,
  getTeamHistory,
  getTeamMembers,
  getTeams,
  leaveTeam,
  removeTeamMember,
  updateTeamMemberRole,
  updateTeam,
} from "../controllers/team.controller";
import { GlobalRole } from "../generated/prisma/enums";
import { loadCurrentUser } from "../middleware/load-current-user";
import { requireAuth } from "../middleware/require-auth";
import { requireGlobalRole } from "../middleware/require-global-role";
import {
  getTeamInvitations,
  sendTeamInvitation,
} from "../controllers/team-invitation.controller";

const router = Router();
const teamAdminAccountOnly = requireGlobalRole(
  GlobalRole.SUPER_ADMIN,
  GlobalRole.ADMIN,
);

router.use(requireAuth, loadCurrentUser);

router.get("/", getTeams);
router.get("/directory", (_req, res) => {
  res.status(404).json({ message: "Team directory is no longer available" });
});
router.get("/history", getTeamHistory);
router.get("/:teamId/invitations", getTeamInvitations);
router.post("/:teamId/invitations", sendTeamInvitation);
router.get("/:teamId/members", getTeamMembers);
router.patch(
  "/:teamId/members/:userId",
  teamAdminAccountOnly,
  updateTeamMemberRole,
);
router.delete("/:teamId/members/me", leaveTeam);
router.delete("/:teamId/members/:userId", removeTeamMember);
router.get("/:teamId", getTeam);
router.post("/", teamAdminAccountOnly, createTeam);
router.patch("/:teamId", teamAdminAccountOnly, updateTeam);
router.delete("/:teamId", teamAdminAccountOnly, deleteTeam);

export default router;
