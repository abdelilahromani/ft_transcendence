import type { Request, Response, NextFunction } from "express";
import { getTasksService } from "../services/task.service";

export async function getPublicTasks(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = req.apiUserId;

    if (!userId) {
      return res.status(401).json({
        error: "Unauthorized",
      });
    }

    const tasks = await getTasksService({});

    return res.status(200).json(tasks);
  } catch (error) {
    next(error);
  }
}
