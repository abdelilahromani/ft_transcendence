import { Router } from "express";
import {
  getApiKey,
  createApiKey,
  regenerateApiKey,
  revokeApiKey,
} from "../controllers/api-key.controller";

const router = Router();

router.get("/", getApiKey);
router.post("/", createApiKey);
router.put("/", regenerateApiKey);
router.delete("/", revokeApiKey);

export default router;
