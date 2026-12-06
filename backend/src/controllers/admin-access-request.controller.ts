import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import {
  AdminAccessRequesterNotFoundError,
  AdminAccessRequestAlreadyPendingError,
  AdminAccessRequestNotFoundError,
  AdminAccessRequestNotAllowedError,
  AdminAccessRequestNotPendingError,
  AdminAccessRequestReasonRequiredError,
  AdminAccessRequesterNotEligibleError,
  AdminAccessRequestReviewDeniedError,
  AdminAccessRequestSelfReviewError,
} from "../errors/admin-access-request.errors";
import {
  approveAdminAccessRequestService,
  cancelMyAdminAccessRequestService,
  createAdminAccessRequestService,
  getMyAdminAccessRequestService,
  listAdminAccessRequestsService,
  listMyAdminAccessReviewsService,
  rejectAdminAccessRequestService,
} from "../services/admin-access-request.service";
import {
  adminAccessRequestIdValidator,
  adminAccessRequestListQueryValidator,
  approveAdminAccessRequestValidator,
  cancelAdminAccessRequestValidator,
  createAdminAccessRequestValidator,
  myAdminAccessReviewQueryValidator,
  rejectAdminAccessRequestValidator,
} from "../validators/admin-access-request.validator";
import type { Server } from "socket.io";
import type { Notification } from "../generated/prisma/client";
import { emitNotificationCreated } from "../sockets/notification.socket";
import { userRoom } from "../sockets/presence.socket";

function emitNotifications(req: Request, notifications: Notification[]) {
  const io = req.app.get("io") as Server | undefined;
  if (!io) return;
  for (const notification of notifications) {
    emitNotificationCreated(io, notification);
  }
}

function emitAdminAccessRequestChanged(
  req: Request,
  adminIds: { id: string }[],
  requesterId?: string,
) {
  const io = req.app.get("io") as Server | undefined;
  if (!io) return;
  const recipientIds = new Set(adminIds.map(({ id }) => id));
  if (requesterId) recipientIds.add(requesterId);
  for (const id of recipientIds) {
    io.to(userRoom(id)).emit("admin-access-request:changed");
  }
}

function getAuthenticatedRequesterId(
  req: Request,
  res: Response,
): string | undefined {
  const requesterId = req.auth?.userId;

  if (!requesterId) {
    res.status(401).json({ message: "Authentication required" });
    return undefined;
  }

  return requesterId;
}

export async function createAdminAccessRequest(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const requesterId = getAuthenticatedRequesterId(req, res);
  if (!requesterId) {
    return;
  }

  const result = createAdminAccessRequestValidator.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({
      message: "Invalid Admin access request data",
      errors: z.flattenError(result.error),
    });
    return;
  }

  try {
    const { adminIds, ...request } = await createAdminAccessRequestService(
      requesterId,
      result.data,
    );
    emitAdminAccessRequestChanged(req, adminIds, requesterId);
    res.status(201).json({ request });
  } catch (error) {
    if (error instanceof AdminAccessRequesterNotFoundError) {
      res.status(404).json({ message: error.message });
      return;
    }

    if (error instanceof AdminAccessRequestNotAllowedError) {
      res.status(403).json({ message: error.message });
      return;
    }

    if (error instanceof AdminAccessRequestAlreadyPendingError) {
      res.status(409).json({ message: error.message });
      return;
    }

    if (error instanceof AdminAccessRequestReasonRequiredError) {
      res.status(400).json({ message: error.message });
      return;
    }

    next(error);
  }
}

export async function listAdminAccessRequests(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const result = adminAccessRequestListQueryValidator.safeParse(req.query);

  if (!result.success) {
    res.status(400).json({
      message: "Invalid Admin access request filters",
      errors: z.flattenError(result.error),
    });
    return;
  }

  try {
    const response = await listAdminAccessRequestsService(result.data);
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
}

export async function approveAdminAccessRequest(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const reviewerId = getAuthenticatedRequesterId(req, res);
  if (!reviewerId) {
    return;
  }

  const requestIdResult = adminAccessRequestIdValidator.safeParse(
    req.params.requestId,
  );
  if (!requestIdResult.success) {
    res.status(400).json({ message: "Invalid Admin access request ID" });
    return;
  }

  const dataResult = approveAdminAccessRequestValidator.safeParse(req.body);
  if (!dataResult.success) {
    res.status(400).json({
      message: "Invalid Admin access request review data",
      errors: z.flattenError(dataResult.error),
    });
    return;
  }

  try {
    const { notification, adminIds, ...request } = await approveAdminAccessRequestService(
      requestIdResult.data,
      reviewerId,
      dataResult.data,
    );
    emitNotifications(req, [notification]);
    emitAdminAccessRequestChanged(req, adminIds);
    res.status(200).json({ request });
  } catch (error) {
    if (error instanceof AdminAccessRequestNotFoundError) {
      res.status(404).json({ message: error.message });
      return;
    }

    if (error instanceof AdminAccessRequestReviewDeniedError) {
      res.status(403).json({ message: error.message });
      return;
    }

    if (error instanceof AdminAccessRequestSelfReviewError) {
      res.status(403).json({ message: error.message });
      return;
    }

    if (
      error instanceof AdminAccessRequestNotPendingError ||
      error instanceof AdminAccessRequesterNotEligibleError
    ) {
      res.status(409).json({ message: error.message });
      return;
    }

    next(error);
  }
}

export async function rejectAdminAccessRequest(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const reviewerId = getAuthenticatedRequesterId(req, res);
  if (!reviewerId) {
    return;
  }

  const requestIdResult = adminAccessRequestIdValidator.safeParse(
    req.params.requestId,
  );
  if (!requestIdResult.success) {
    res.status(400).json({ message: "Invalid Admin access request ID" });
    return;
  }

  const dataResult = rejectAdminAccessRequestValidator.safeParse(req.body);
  if (!dataResult.success) {
    res.status(400).json({
      message: "Invalid Admin access request review data",
      errors: z.flattenError(dataResult.error),
    });
    return;
  }

  try {
    const { notification, adminIds, ...request } = await rejectAdminAccessRequestService(
      requestIdResult.data,
      reviewerId,
      dataResult.data,
    );
    emitNotifications(req, [notification]);
    emitAdminAccessRequestChanged(req, adminIds);
    res.status(200).json({ request });
  } catch (error) {
    if (error instanceof AdminAccessRequestNotFoundError) {
      res.status(404).json({ message: error.message });
      return;
    }

    if (
      error instanceof AdminAccessRequestReviewDeniedError ||
      error instanceof AdminAccessRequestSelfReviewError
    ) {
      res.status(403).json({ message: error.message });
      return;
    }

    if (error instanceof AdminAccessRequestNotPendingError) {
      res.status(409).json({ message: error.message });
      return;
    }

    next(error);
  }
}

export async function getMyAdminAccessRequest(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const requesterId = getAuthenticatedRequesterId(req, res);
  if (!requesterId) {
    return;
  }

  try {
    const request = await getMyAdminAccessRequestService(requesterId);
    res.status(200).json({ request });
  } catch (error) {
    next(error);
  }
}

export async function listMyAdminAccessReviews(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const requesterId = getAuthenticatedRequesterId(req, res);
  if (!requesterId) return;

  const query = myAdminAccessReviewQueryValidator.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({
      message: "Invalid Admin access review filters",
      errors: z.flattenError(query.error),
    });
    return;
  }

  try {
    res.json(await listMyAdminAccessReviewsService(requesterId, query.data));
  } catch (error) {
    next(error);
  }
}

export async function cancelMyAdminAccessRequest(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const requesterId = getAuthenticatedRequesterId(req, res);
  if (!requesterId) {
    return;
  }

  const result = cancelAdminAccessRequestValidator.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({
      message: "A valid Admin access request ID is required",
      errors: z.flattenError(result.error),
    });
    return;
  }

  try {
    const { adminIds, ...request } = await cancelMyAdminAccessRequestService(
      requesterId,
      result.data.requestId,
    );
    emitAdminAccessRequestChanged(req, adminIds, requesterId);
    res.status(200).json({ request });
  } catch (error) {
    if (error instanceof AdminAccessRequestNotFoundError) {
      res.status(404).json({ message: error.message });
      return;
    }

    if (error instanceof AdminAccessRequestNotPendingError) {
      res.status(409).json({ message: error.message });
      return;
    }

    next(error);
  }
}
