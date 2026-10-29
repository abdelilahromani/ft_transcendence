import { Router } from "express";
import {
  deleteAdminUser,
  getAdminUser,
  getAdminUsers,
  updateAdminUser,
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
router.patch(
  "/users/:userId",
  requireGlobalRole(GlobalRole.ADMIN),
  updateAdminUser,
);
router.delete(
  "/users/:userId",
  requireGlobalRole(GlobalRole.ADMIN),
  deleteAdminUser,
);

export default router;
