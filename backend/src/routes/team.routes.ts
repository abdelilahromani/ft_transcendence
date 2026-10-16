import { Router } from "express";
import {
  createTeam,
  getTeam,
  getTeams,
} from "../controllers/team.controller";
import { requireUser } from "../middleware/require-user";

const router = Router();

router.get("/", requireUser, getTeams);
router.get("/:teamId", requireUser, getTeam);
router.post("/", requireUser, createTeam);

export default router;
