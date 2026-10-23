import { Router } from "express";
import { requireUser } from "../middleware/require-user";
import messageRoutes from "./message.routes";
import {
  createDirectConversation,
  createTeamConversation,
  listConversations,
} from "../controllers/conversation.controller";

const router = Router();

router.use(requireUser);

router.get("/", listConversations);
router.post("/direct", createDirectConversation);
router.post("/team", createTeamConversation);

router.use("/:conversationId/messages", messageRoutes);

export default router;
