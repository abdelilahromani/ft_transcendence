import rateLimit from "express-rate-limit";

export const publicApiRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => req.auth!.userId,
  message: {
    error: "Too many requests, please try again later",
  },
});
