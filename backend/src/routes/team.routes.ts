import { Router } from "express";
import {
  addTeamMember,
  createTeam,
  deleteTeam,
  getTeam,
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

const router = Router();
const canWrite = requireGlobalRole(
  GlobalRole.ADMIN,
  GlobalRole.MODERATOR,
  GlobalRole.USER,
);

router.use(requireAuth, loadCurrentUser);

router.get("/", getTeams);
router.get("/:teamId/members", getTeamMembers);
router.post("/:teamId/members", canWrite, addTeamMember);
router.patch("/:teamId/members/:userId", canWrite, updateTeamMemberRole);
router.patch("/:teamId/owner", canWrite, transferTeamOwnership);
router.delete("/:teamId/members/me", leaveTeam);
router.delete("/:teamId/members/:userId", canWrite, removeTeamMember);
router.get("/:teamId", getTeam);
router.post("/", canWrite, createTeam);
router.patch("/:teamId", canWrite, updateTeam);
router.delete("/:teamId", canWrite, deleteTeam);

export default router;
