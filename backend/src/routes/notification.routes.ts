import { Router } from "express";
import { requireAuth } from "../middleware/require-auth";
import {
  listNotifications,
  markNotificationRead,
} from "../controllers/notification.controller";

const router = Router();

router.use(requireAuth);
router.get("/", listNotifications);
router.patch("/:notificationId/read", markNotificationRead);

export default router;