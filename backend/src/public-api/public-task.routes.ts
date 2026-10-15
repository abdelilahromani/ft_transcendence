import { apiKeyAuth } from "../middleware/api-key-auth.middleware";
import { getPublicTasks } from "./public-task.controller";
import { Router } from "express";

const router = Router();

router.get("/tasks", apiKeyAuth, getPublicTasks);

export default router;
