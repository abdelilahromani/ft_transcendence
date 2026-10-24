import { Router } from "express";
import {
  getAdminUser,
  getAdminUsers,
} from "../controllers/admin.controller";
import { GlobalRole } from "../generated/prisma/enums";
import { loadCurrentUser } from "../middleware/load-current-user";
import { requireAuth } from "../middleware/require-auth";
import { requireGlobalRole } from "../middleware/require-global-role";

const router = Router();

router.use(
  requireAuth,
  loadCurrentUser,
  requireGlobalRole(GlobalRole.ADMIN, GlobalRole.MODERATOR),
);

router.get("/users", getAdminUsers);
router.get("/users/:userId", getAdminUser);

export default router;
