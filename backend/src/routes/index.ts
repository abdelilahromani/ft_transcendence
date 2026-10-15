import { Router } from "express";
import taskRoutes from "./task.routes";
import apiKeyRoutes from "./api-key.routes";
import { apiKeyAuth } from "../middleware/api-key-auth.middleware";

const router = Router();

router.use("/tasks", taskRoutes);
router.use("/api-key", apiKeyRoutes);
router.use("/public/tasks", apiKeyAuth, taskRoutes);

export default router;
