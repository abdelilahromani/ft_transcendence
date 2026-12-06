import { Router } from "express";
import {
  register,
  login,
  me,
  logout,
  verifyEmail,
  resendVerification,
  requestPasswordReset,
  resetPasswordController,
} from "../controllers/auth.controller";
import { requireAuth } from "../middleware/require-auth";
import { callback42OAuth, start42OAuth } from "../controllers/oauth.controller";
import { rateLimit } from "express-rate-limit";

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    message: "Too many sign-in attempts. Please try again later.",
  },
});

const resendVerificationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    message: "Too many requests. Please try again later.",
  },
});

const forgotPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    message: "Too many requests. Please try again later.",
  },
});

const resetPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    message: "Too many requests. Please try again later.",
  },
});

const router = Router();

router.post("/register", register);
router.post("/login", loginLimiter, login);
router.get("/me", requireAuth, me);
router.post("/logout", requireAuth, logout);
router.get("/42", start42OAuth);
router.get("/42/callback", callback42OAuth);
router.post("/verify-email", verifyEmail);
router.post(
  "/resend-verification",
  resendVerificationLimiter,
  resendVerification
);
router.post(
  "/forgot-password",
  forgotPasswordLimiter,
  requestPasswordReset
);
  
router.post(
  "/reset-password",
  resetPasswordLimiter,
  resetPasswordController
);

export default router;
