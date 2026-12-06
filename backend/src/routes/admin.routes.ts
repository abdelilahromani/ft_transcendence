import { register } from "../controllers/auth.controller";
import { Router } from "express";
import {
  deleteAdminUser,
  getAdminUser,
  getAdminUsers,
  updateAdminUser,
  updateAdminUserRole,
} from "../controllers/admin.controller";
import { GlobalRole } from "../generated/prisma/enums";
import { loadCurrentUser } from "../middleware/load-current-user";
import { requireAuth } from "../middleware/require-auth";
import { requireGlobalRole } from "../middleware/require-global-role";

const router = Router();

router.use(
  requireAuth,
  loadCurrentUser,
  requireGlobalRole(GlobalRole.SUPER_ADMIN),
);

router.post("/users", register);
router.get("/users", getAdminUsers);
router.get("/users/:userId", getAdminUser);
router.patch("/users/:userId/role", updateAdminUserRole);
router.patch("/users/:userId", updateAdminUser);
router.delete("/users/:userId", deleteAdminUser);

export default router;
