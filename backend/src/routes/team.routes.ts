import { Router } from "express";
import { createTeam } from "../controllers/team.controller";
import { requireUser } from "../middleware/require-user";

const router = Router();

router.post("/", requireUser, createTeam);

export default router;
