import { Router } from "express";
import {
  createApiKey,
  regenerateApiKey,
  revokeApiKey,
} from "../controllers/api-key.controller";

const router = Router();

router.post("/", createApiKey);
router.put("/", regenerateApiKey);
router.delete("/", revokeApiKey);

export default router;
