import type { Request, Response, NextFunction } from "express";
import { z } from "zod";

import { createTaskSchema } from "../validators/task.validator";
import { createTaskService, getTasksService } from "../services/task.service";

export async function createTask(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const result = createTaskSchema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        error: "Invalid task data",
        details: z.flattenError(result.error),
      });
    }

    const task = await createTaskService({
      ...result.data,
      createdById: "Ayoub",
    });

    return res.status(201).json(task);
  } catch (error) {
    next(error);
  }
}

export async function getTasks(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const tasks = await getTasksService();

    return res.status(200).json({ tasks });
  } catch (error) {
    next(error);
  }
}
