import { Router } from "express";
import { requireAuth } from "../middleware/require-auth";
import {
  acceptFriendRequest,
  getFriends,
  rejectFriendRequest,
  removeFriend,
  sendFriendRequest,
  getPendingFriendRequests
} from "../controllers/friend.controller"

const router = Router();

router.post("/requests", requireAuth, sendFriendRequest);
router.patch("/requests/:friendshipId/accept", requireAuth, acceptFriendRequest);
router.delete("/requests/:friendshipId", requireAuth, rejectFriendRequest);
router.get("/requests", requireAuth, getPendingFriendRequests);
router.get("/", requireAuth, getFriends);
router.delete("/:userId", requireAuth, removeFriend);

export default router;
