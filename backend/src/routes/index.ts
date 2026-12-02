import { Router } from "express";
import taskRoutes from "./task.routes";
import apiKeyRoutes from "./api-key.routes";
import { apiKeyAuth } from "../middleware/api-key-auth.middleware";
import { publicApiRateLimit } from "../middleware/rate-limit.middleware";
import teamRoutes from "./team.routes";
import conversationRoutes from "./conversation.routes";
import authRoutes from "./auth.routes";
import userRoutes from "./user.routes";
import friendRoutes from "./friend.routes";
import { requireAuth } from "../middleware/require-auth";
import adminRoutes from "./admin.routes";
import teamInvitationRoutes from "./team-invitation.routes";
import adminAccessRequestRoutes from "./admin-access-request.routes";
import notificationRoutes from "./notification.routes";

const router = Router();

router.use("/api-key", requireAuth, apiKeyRoutes);
router.use("/public/tasks", apiKeyAuth, publicApiRateLimit, taskRoutes);
router.use("/tasks", requireAuth, taskRoutes);
router.use("/teams", teamRoutes);
router.use("/conversations", conversationRoutes);
router.use("/auth", authRoutes);
router.use("/users", userRoutes);
router.use("/friends", friendRoutes);
router.use("/admin", adminRoutes);
router.use("/admin-access-requests", adminAccessRequestRoutes);
router.use("/team-invitations", teamInvitationRoutes);
router.use("/notifications", notificationRoutes);

export default router;
