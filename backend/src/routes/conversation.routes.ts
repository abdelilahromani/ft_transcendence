import { Router } from "express";
import { requireUser } from "../middleware/require-user";
import messageRoutes from "./message.routes";

const router = Router();

router.use(requireUser);

// Conversation endpoints will be added after their controllers exist.

router.use("/:conversationId/messages", messageRoutes);

export default router;
