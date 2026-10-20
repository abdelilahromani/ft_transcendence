import { Router } from "express";
import taskRoutes from "./task.routes";
import teamRoutes from "./team.routes";
import conversationRoutes from "./conversation.routes";

const router = Router();

router.use("/tasks", taskRoutes);
router.use("/teams", teamRoutes);
router.use("/conversations", conversationRoutes);

export default router;
