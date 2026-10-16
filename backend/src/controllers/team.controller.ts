import type { NextFunction, Request, Response } from "express";
import {
  createTeamValidator,
  teamIdValidator,
} from "../validators/team.validator";
import {
  createTeamService,
  getTeamService,
  getUserTeamsService,
  TeamAccessDeniedError,
  TeamNotFoundError,
  UserNotFoundError,
} from "../services/team.service";

export async function getTeam(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const result = teamIdValidator.safeParse(req.params.teamId);

  if (!result.success) {
    res.status(400).json({ message: "Invalid team ID" });
    return;
  }

  try {
    const team = await getTeamService(result.data, res.locals.userId);
    res.status(200).json(team);
  } catch (error) {
    if (error instanceof TeamNotFoundError) {
      res.status(404).json({ message: error.message });
      return;
    }

    if (error instanceof TeamAccessDeniedError) {
      res.status(403).json({ message: error.message });
      return;
    }

    next(error);
  }
}

export async function getTeams(
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const teams = await getUserTeamsService(res.locals.userId);
    res.status(200).json({ teams });
  } catch (error) {
    next(error);
  }
}

export async function createTeam(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const result = createTeamValidator.safeParse(req.body);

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
