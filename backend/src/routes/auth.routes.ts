import { Router } from "express";
import {
  register,
  login,
  me,
  logout,
} from "../controllers/auth.controller";
import { requireAuth } from "../middleware/require-auth";
import { callback42OAuth, start42OAuth } from "../controllers/oauth.controller";

const router = Router();

router.post("/register", register);
router.post("/login", login);
router.get("/me", requireAuth, me);
router.post("/logout", requireAuth, logout);
router.get("/42", start42OAuth);
router.get("/42/callback", callback42OAuth);

export default router;
