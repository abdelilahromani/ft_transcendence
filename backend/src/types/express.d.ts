declare global {
  namespace Express {
    interface Request {
      auth?: {
        userId: string;
        authType: "session" | "oauth" | "apiKey";
      };
    }
  }
}

export {};
