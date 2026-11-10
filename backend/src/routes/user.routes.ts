import { Router } from "express";

import { requireAuth } from "../middleware/require-auth";

import { updateProfile } from "../controllers/user.controller"

const router = Router();

router.patch("/me", requireAuth, updateProfile);

export default router;