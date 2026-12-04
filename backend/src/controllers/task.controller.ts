import type { Request, Response, NextFunction } from "express";
import type { Server } from "socket.io";
import { z } from "zod";
import { emitNotificationCreated } from "../sockets/notification.socket";

import {
  createTaskSchema,
  taskIdSchema,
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
import { teamRoom } from "../sockets/team.socket";

export async function createTask(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = req.auth?.userId;

    if (!userId) {
      return res.status(401).json({
        error: "Unauthorized",
      });
    }

    const result = createTaskSchema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        error: "Invalid task data",
        details: z.flattenError(result.error),
      });
    }

    const serviceResult = await createTaskService(userId, result.data);

    if (!serviceResult.success) {
      if (serviceResult.reason === "TEAM_NOT_FOUND") {
        return res.status(404).json({
          error: "Team not found",
        });
      }

      if (serviceResult.reason === "NO_TASK_PERMISSION") {
        return res.status(403).json({
          error: "You do not have permission to create tasks",
        });
      }

      if (serviceResult.reason === "ASSIGNEE_NOT_FOUND") {
        return res.status(404).json({
          error: "Assignee not found",
        });
      }

      if (serviceResult.reason === "INVALID_ASSIGNEE") {
        return res.status(400).json({
          error: "Assignee must be a member of the team",
        });
      }
    }

    const io = req.app.get("io") as Server | undefined;

    io?.to(teamRoom(serviceResult.task.teamId)).emit(
      "task:created",
      serviceResult.task,
    );

    if (io) {
      for (const notification of serviceResult.notifications) {
        emitNotificationCreated(io, notification);
      }
    }

    return res.status(201).json({
      task: serviceResult.task,
    });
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
    const userId = req.auth?.userId;

    if (!userId) {
      return res.status(401).json({
        error: "Unauthorized",
      });
    }

    const result = taskQuerySchema.safeParse(req.query);

    if (!result.success) {
      return res.status(400).json({
        error: "Invalid task query",
        details: z.flattenError(result.error),
      });
    }

    const data = await getTasksService(userId, result.data);

    return res.status(200).json(data);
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
    const userId = req.auth?.userId;

    if (!userId) {
      return res.status(401).json({
        error: "Unauthorized",
      });
    }

    const idResult = taskIdSchema.safeParse(req.params.id);

    if (!idResult.success) {
      return res.status(400).json({
        error: "Invalid task ID",
        details: z.flattenError(idResult.error),
      });
    }

    const serviceResult = await getTaskService(req.params.id, userId);

    if (!serviceResult.success) {
      return res.status(404).json({
        error: "Task not found",
      });
    }

    return res.status(200).json({
      task: serviceResult.task,
    });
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
    const userId = req.auth?.userId;

    if (!userId) {
      return res.status(401).json({
        error: "Unauthorized",
      });
    }

    const result = updateTaskSchema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        error: "Invalid task data",
        details: z.flattenError(result.error),
      });
    }

    const idResult = taskIdSchema.safeParse(req.params.id);

    if (!idResult.success) {
      return res.status(400).json({
        error: "Invalid task ID",
        details: z.flattenError(idResult.error),
      });
    }

    const serviceResult = await updateTaskService(
      req.params.id,
      userId,
      result.data,
    );

    if (!serviceResult.success) {
      if (serviceResult.reason === "NOT_FOUND") {
        return res.status(404).json({
          error: "Task not found",
        });
      }

      if (serviceResult.reason === "NO_TASK_PERMISSION") {
        return res.status(403).json({
          error: "You do not have permission to update tasks",
        });
      }

      if (serviceResult.reason === "ASSIGNEE_NOT_FOUND") {
        return res.status(404).json({
          error: "Assignee not found",
        });
      }

      if (serviceResult.reason === "INVALID_ASSIGNEE") {
        return res.status(400).json({
          error: "Assignee must be a member of the team",
        });
      }
    }

    const io = req.app.get("io") as Server | undefined;

    io?.to(teamRoom(serviceResult.task.teamId)).emit(
      "task:updated",
      serviceResult.task,
    );

    if (io) {
      for (const notification of serviceResult.notifications) {
        emitNotificationCreated(io, notification);
      }
    }

    return res.status(200).json({
      task: serviceResult.task,
    });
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
    const userId = req.auth?.userId;

    if (!userId) {
      return res.status(401).json({
        error: "Unauthorized",
      });
    }

    const idResult = taskIdSchema.safeParse(req.params.id);

    if (!idResult.success) {
      return res.status(400).json({
        error: "Invalid task ID",
        details: z.flattenError(idResult.error),
      });
    }

    const serviceResult = await deleteTaskService(req.params.id, userId);

    if (!serviceResult.success) {
      if (serviceResult.reason === "NOT_FOUND") {
        return res.status(404).json({
          error: "Task not found",
        });
      }

      if (serviceResult.reason === "NO_TASK_PERMISSION") {
        return res.status(403).json({
          error: "You do not have permission to delete tasks",
        });
      }
    }

    const io = req.app.get("io") as Server | undefined;

    io?.to(teamRoom(serviceResult.task.teamId)).emit(
      "task:deleted",
      serviceResult.task,
    );

    if (io) {
      for (const notification of serviceResult.notifications) {
        emitNotificationCreated(io, notification);
      }
    }

    return res.status(200).json({
      message: "Task deleted successfully",
    });
  } catch (error) {
    next(error);
  }
}
