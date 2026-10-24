import { Router } from "express";
import { requireAuth } from "../middleware/require-auth";
import messageRoutes from "./message.routes";
import {
  createDirectConversation,
  createTeamConversation,
  listConversations,
} from "../controllers/conversation.controller";

const router = Router();

router.use(requireAuth);

router.get("/", listConversations);
router.post("/direct", createDirectConversation);
router.post("/team", createTeamConversation);

router.use("/:conversationId/messages", messageRoutes);

export default router;
