import type { NextFunction, Request, Response } from "express";
import type { Server } from "socket.io";
import { z } from "zod";
import {
  listNotificationsService,
  markNotificationReadService,
} from "../services/notification.service";
import { emitNotificationRead } from "../sockets/notification.socket";

export async function listNotifications(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const userId = req.auth?.userId;
  if (!userId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  try {
    const page = z.coerce.number().int().min(1).max(1_000_000).safeParse(
      req.query.page ?? 1,
    );
    if (!page.success) {
      res.status(400).json({ message: "Invalid page" });
      return;
    }
    res.status(200).json(await listNotificationsService(userId, page.data));
  } catch (error) {
    next(error);
  }
}

export async function markNotificationRead(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const userId = req.auth?.userId;
  if (!userId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const id = z.uuid().safeParse(req.params.notificationId);
  if (!id.success) {
    res.status(400).json({ message: "Invalid notification ID" });
    return;
  }

  try {
    const found = await markNotificationReadService(userId, id.data);
    if (!found) {
      res.status(404).json({ message: "Notification not found" });
      return;
    }

    const io = req.app.get("io") as Server | undefined;
    if (io) emitNotificationRead(io, userId);
    res.status(204).end();
  } catch (error) {
    next(error);
  }
}
