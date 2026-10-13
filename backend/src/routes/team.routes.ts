import { Router } from "express";
import { createTeam, getTeams } from "../controllers/team.controller";
import { requireUser } from "../middleware/require-user";

const router = Router();

router.get("/", requireUser, getTeams);
router.post("/", requireUser, createTeam);

export default router;
