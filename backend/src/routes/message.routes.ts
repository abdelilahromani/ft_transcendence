import { Router } from "express";
import {
  createMessage,
  listMessages,
} from "../controllers/message.controller";

const router = Router({ mergeParams: true });

router.get("/", listMessages);
router.post("/", createMessage);

export default router;
