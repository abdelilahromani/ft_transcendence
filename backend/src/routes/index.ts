import { Router } from "express";
import taskRoutes from "./task.routes";
import apiKeyRoutes from "./api-key.routes";
import { apiKeyAuth } from "../middleware/api-key-auth.middleware";
import { publicApiRateLimit } from "../middleware/rate-limit.middleware";
import teamRoutes from "./team.routes";
import conversationRoutes from "./conversation.routes";
import authRoutes from "./auth.routes";

const router = Router();

router.use("/api-key", apiKeyRoutes);
router.use("/public/tasks", apiKeyAuth, publicApiRateLimit, taskRoutes);
router.use("/tasks", taskRoutes);
router.use("/teams", teamRoutes);
router.use("/conversations", conversationRoutes);
router.use("/auth", authRoutes);

export default router;
