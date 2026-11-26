import { Router } from "express";
import {
  createTeam,
  deleteTeam,
  getTeam,
  getTeamDirectory,
  getTeamMembers,
  getTeams,
  leaveTeam,
  removeTeamMember,
  transferTeamOwnership,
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
const canWrite = requireGlobalRole(
  GlobalRole.ADMIN,
  GlobalRole.MODERATOR,
  GlobalRole.USER,
);

router.use(requireAuth, loadCurrentUser);

router.get("/", getTeams);
router.get("/directory", getTeamDirectory);
router.get("/:teamId/invitations", getTeamInvitations);
router.post("/:teamId/invitations", canWrite, sendTeamInvitation);
router.get("/:teamId/members", getTeamMembers);
router.patch("/:teamId/members/:userId", canWrite, updateTeamMemberRole);
router.patch("/:teamId/owner", canWrite, transferTeamOwnership);
router.delete("/:teamId/members/me", leaveTeam);
router.delete("/:teamId/members/:userId", canWrite, removeTeamMember);
router.get("/:teamId", getTeam);
router.post("/", canWrite, createTeam);
router.patch("/:teamId", canWrite, updateTeam);
router.delete("/:teamId", canWrite, deleteTeam);

export default router;
