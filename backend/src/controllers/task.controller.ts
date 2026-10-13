import type { Request, Response, NextFunction } from "express";
import { z } from "zod";

import {
  createTaskSchema,
  taskQuerySchema,
  updateTaskSchema,
} from "../validators/task.validator";
import {
  createTaskService,
  getTasksService,
  getTaskService,
  updateTaskService,
  deleteTaskService,
} from "../services/task.service";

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
    const result = taskQuerySchema.safeParse(req.query);

    if (!result.success) {
      return res.status(400).json({
        error: "Invalid task query",
        details: z.flattenError(result.error),
      });
    }

    const tasks = await getTasksService(result.data);

    return res.status(200).json({ tasks });
  } catch (error) {
    next(error);
  }
}

export async function getTask(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = req.params.id;
    const task = await getTaskService(id);
    if (!task) {
      return res.status(404).json({ error: "Task not found" });
    }
    return res.status(200).json({ task });
  } catch (error) {
    next(error);
  }
}

export async function updateTask(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = req.params.id;

    const result = updateTaskSchema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        error: "Invalid task data",
        details: z.flattenError(result.error),
      });
    }

    const existingTask = await getTaskService(id);

    if (!existingTask) {
      return res.status(404).json({
        error: "Task not found",
      });
    }

    const task = await updateTaskService(id, result.data);

    return res.status(200).json({ task });
  } catch (error) {
    next(error);
  }
}

export async function deleteTask(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = req.params.id;

    const task = await getTaskService(id);

    if (!task) {
      return res.status(404).json({
        error: "Task not found",
      });
    }

    await deleteTaskService(id);

    return res.status(200).json({
      message: "Task deleted successfully",
    });
  } catch (error) {
    next(error);
  }
}
