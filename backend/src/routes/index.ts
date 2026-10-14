import { Router } from "express";
import taskRoutes from "./task.routes";
import apiKeyRoutes from "./api-key.routes";

const router = Router();

router.use("/tasks", taskRoutes);
router.use("/api-key", apiKeyRoutes);

export default router;
