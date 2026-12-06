import type { GlobalRole } from "../generated/prisma/enums";

declare global {
  namespace Express {
    interface Request {
      auth?: {
        userId: string;
        sessionId?: string;
        authType: "session" | "oauth" | "apiKey";
      };
    }

    interface Locals {
      userId: string;
      globalRole: GlobalRole;
    }
  }
}

export {};
