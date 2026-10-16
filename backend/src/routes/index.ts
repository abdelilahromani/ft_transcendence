import { Router } from "express";
import taskRoutes from "./task.routes";
import apiKeyRoutes from "./api-key.routes";
import { apiKeyAuth } from "../middleware/api-key-auth.middleware";
import { publicApiRateLimit } from "../middleware/rate-limit.middleware";

const router = Router();

router.use("/tasks", taskRoutes);
router.use("/api-key", apiKeyRoutes);
router.use("/public/tasks", apiKeyAuth, publicApiRateLimit, taskRoutes);

export default router;
