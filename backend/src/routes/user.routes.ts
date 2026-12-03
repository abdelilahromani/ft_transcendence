import { Router } from "express";
import { requireAuth } from "../middleware/require-auth";
import {
  getPlatformUsers,
  getUserProfile,
  updateProfile,
  uploadAvatar,
  deleteOwnAccount
} from "../controllers/user.controller"
import { upload } from "../middleware/avatar-upload"

const router = Router();

router.patch("/me", requireAuth, updateProfile);
router.post("/me/avatar", requireAuth, upload.single("avatar"), uploadAvatar)
router.delete("/me", requireAuth, deleteOwnAccount);
router.get("/", requireAuth, getPlatformUsers);
router.get("/:userId", requireAuth, getUserProfile);

export default router;
