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
  updateTeamMemberRole,
  updateTeam,
} from "../controllers/team.controller";
import { requireUser } from "../middleware/require-user";

const router = Router();

router.get("/", requireUser, getTeams);
router.get("/:teamId/members", requireUser, getTeamMembers);
router.post("/:teamId/members", requireUser, addTeamMember);
router.patch("/:teamId/members/:userId", requireUser, updateTeamMemberRole);
router.delete("/:teamId/members/me", requireUser, leaveTeam);
router.delete("/:teamId/members/:userId", requireUser, removeTeamMember);
router.get("/:teamId", requireUser, getTeam);
router.post("/", requireUser, createTeam);
router.patch("/:teamId", requireUser, updateTeam);
router.delete("/:teamId", requireUser, deleteTeam);

export default router;
