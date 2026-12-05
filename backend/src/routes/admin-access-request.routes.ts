import { Router } from "express";
import {
  approveAdminAccessRequest,
  cancelMyAdminAccessRequest,
  createAdminAccessRequest,
  getMyAdminAccessRequest,
  listAdminAccessRequests,
  listMyAdminAccessReviews,
  rejectAdminAccessRequest,
} from "../controllers/admin-access-request.controller";
import { GlobalRole } from "../generated/prisma/enums";
import { loadCurrentUser } from "../middleware/load-current-user";
import { requireAuth } from "../middleware/require-auth";
import { requireGlobalRole } from "../middleware/require-global-role";

const router = Router();
const systemAdminOnly = requireGlobalRole(GlobalRole.SUPER_ADMIN);

router.use(requireAuth, loadCurrentUser);

router.get("/me", getMyAdminAccessRequest);
router.get("/me/reviews", listMyAdminAccessReviews);
router.patch("/me/cancel", cancelMyAdminAccessRequest);
router.post("/", createAdminAccessRequest);
router.get("/", systemAdminOnly, listAdminAccessRequests);
router.patch(
  "/:requestId/approve",
  systemAdminOnly,
  approveAdminAccessRequest,
);
router.patch(
  "/:requestId/reject",
  systemAdminOnly,
  rejectAdminAccessRequest,
);

export default router;
