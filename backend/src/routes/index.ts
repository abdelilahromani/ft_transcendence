import { Router } from "express";
import taskRoutes from "./task.routes";
import teamRoutes from "./team.routes";

const router = Router();

router.use("/tasks", taskRoutes);
router.use("/teams", teamRoutes);

export default router;
