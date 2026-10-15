declare global {
  namespace Express {
    interface Request {
      apiUserId?: string;
    }
  }
}

export {};