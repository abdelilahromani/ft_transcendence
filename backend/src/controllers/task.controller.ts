import type { Request, Response, NextFunction } from "express";
import { createTaskService } from "../services/task.service";

export async function getTasks(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    res.status(200).json({ tasks: [] });
  } catch (error) {
    next(error);
  }
}

export async function createTask(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const task = await createTaskService(req.body);

    res.status(201).json(task);
  } catch (error) {
    next(error);
  }
}
