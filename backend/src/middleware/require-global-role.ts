import type { NextFunction, Request, Response } from "express";
import type { GlobalRole } from "../generated/prisma/enums";

export function requireGlobalRole(...allowedRoles: GlobalRole[]) {
  return function checkGlobalRole(
    _req: Request,
    res: Response,
    next: NextFunction,
  ) {
    if (!allowedRoles.includes(res.locals.globalRole)) {
      res.status(403).json({ message: "You do not have permission to perform this action" });
      return;
    }

    next();
  };
}
