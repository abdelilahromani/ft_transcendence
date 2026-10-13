import type { NextFunction, Request, Response } from "express";
import { createTeamSchema } from "../schemas/team.schema";
import {
  createTeamService,
  UserNotFoundError,
} from "../services/team.service";

export async function createTeam(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const result = createTeamSchema.safeParse(req.body);

  if (!result.success) {
    res.status(400).json({
      message: "Invalid team data",
      errors: result.error.flatten().fieldErrors,
    });
    return;
  }

  try {
    const team = await createTeamService(res.locals.userId, result.data);
    res.status(201).json(team);
  } catch (error) {
    if (error instanceof UserNotFoundError) {
      res.status(404).json({ message: error.message });
      return;
    }

    next(error);
  }
}
