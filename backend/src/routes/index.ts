import { Router } from "express";
import taskRoutes from "./task.routes";
import teamRoutes from "./team.routes";
import authRoutes from "./auth.routes"

const router = Router();

router.use("/tasks", taskRoutes);
router.use("/teams", teamRoutes);
router.use("/auth", authRoutes);

export default router;
