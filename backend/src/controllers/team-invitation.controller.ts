import type { NextFunction, Request, Response } from "express";
import type { Server } from "socket.io";
import { z } from "zod";
import {
  acceptTeamInvitationValidator,
  refuseTeamInvitationValidator,
  resendTeamInvitationValidator,
  sendTeamInvitationValidator,
  teamInvitationIdValidator,
} from "../validators/team-invitation.validator";
import { teamIdValidator } from "../validators/team.validator";
import {
  CannotInviteYourselfError,
  InvitationAccessDeniedError,
  InvitationAlreadyExistsError,
  InvitationAlreadyPendingError,
  InvitationCannotBeDeletedError,
  InvitationNotFoundError,
  InvitationNotPendingError,
  InvitationNotRefusedError,
  UserAlreadyMemberError,
} from "../errors/team-invitation.errors";
import {
  acceptTeamInvitationService,
  cancelTeamInvitationService,
  getMyTeamInvitationsService,
  getTeamInvitationsService,
  refuseTeamInvitationService,
  resendTeamInvitationService,
  sendTeamInvitationService,
} from "../services/team-invitation.service";
import {
  TeamNotFoundError,
  UserNotFoundError,
} from "../services/team.service";
import { conversationRoom } from "../sockets/conversation.socket";
import { emitNotificationCreated } from "../sockets/notification.socket";
import { userRoom } from "../sockets/presence.socket";
import {
  emitTeamInvitationChanged,
  emitTeamMembershipChanged,
  teamRoom,
} from "../sockets/team.socket";

function getAuthenticatedUserId(
  req: Request,
  res: Response,
): string | undefined {
  const userId = req.auth?.userId;

  if (!userId) {
    res.status(401).json({ message: "Authentication required" });
    return undefined;
  }

  return userId;
}

function handleTeamInvitationError(
  error: unknown,
  res: Response,
  next: NextFunction,
) {
  if (error instanceof CannotInviteYourselfError) {
    res.status(400).json({ message: error.message });
    return;
  }

  if (
    error instanceof InvitationNotFoundError ||
    error instanceof TeamNotFoundError ||
    error instanceof UserNotFoundError
  ) {
    res.status(404).json({ message: error.message });
    return;
  }

  if (error instanceof InvitationAccessDeniedError) {
    res.status(403).json({ message: error.message });
    return;
  }

  if (
    error instanceof InvitationAlreadyExistsError ||
    error instanceof InvitationAlreadyPendingError ||
    error instanceof InvitationCannotBeDeletedError ||
    error instanceof InvitationNotPendingError ||
    error instanceof InvitationNotRefusedError ||
    error instanceof UserAlreadyMemberError
  ) {
    res.status(409).json({ message: error.message });
    return;
  }

  next(error);
}

export async function sendTeamInvitation(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const userId = getAuthenticatedUserId(req, res);

  if (!userId) {
    return;
  }

  const teamIdResult = teamIdValidator.safeParse(req.params.teamId);

  if (!teamIdResult.success) {
    res.status(400).json({ message: "Invalid team ID" });
    return;
  }

  const dataResult = sendTeamInvitationValidator.safeParse(req.body);

  if (!dataResult.success) {
    res.status(400).json({
      message: "Invalid invitation data",
      errors: z.flattenError(dataResult.error),
    });
    return;
  }

  try {
    const invitation = await sendTeamInvitationService(
      teamIdResult.data,
      userId,
      dataResult.data,
    );

    const io = req.app.get("io") as Server | undefined;
    if (io) {
      emitTeamInvitationChanged(
        io,
        invitation.teamId,
        invitation.inviteeId,
      );
    }

    res.status(201).json(invitation);
  } catch (error) {
    handleTeamInvitationError(error, res, next);
  }
}

export async function getTeamInvitations(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const userId = getAuthenticatedUserId(req, res);

  if (!userId) {
    return;
  }

  const teamIdResult = teamIdValidator.safeParse(req.params.teamId);

  if (!teamIdResult.success) {
    res.status(400).json({ message: "Invalid team ID" });
    return;
  }

  try {
    const invitations = await getTeamInvitationsService(
      teamIdResult.data,
      userId,
    );
    res.status(200).json(invitations);
  } catch (error) {
    handleTeamInvitationError(error, res, next);
  }
}

export async function getMyTeamInvitations(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const userId = getAuthenticatedUserId(req, res);

  if (!userId) {
    return;
  }

  try {
    const invitations = await getMyTeamInvitationsService(userId);
    res.status(200).json(invitations);
  } catch (error) {
    handleTeamInvitationError(error, res, next);
  }
}

export async function acceptTeamInvitation(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const userId = getAuthenticatedUserId(req, res);

  if (!userId) {
    return;
  }

  const invitationIdResult = acceptTeamInvitationValidator.safeParse(
    req.params.invitationId,
  );

  if (!invitationIdResult.success) {
    res.status(400).json({ message: "Invalid invitation ID" });
    return;
  }

  try {
    const { invitation, conversationId, notification } =
      await acceptTeamInvitationService(
        invitationIdResult.data,
        userId,
      );

    const io = req.app.get("io") as Server | undefined;

    if (io) {
      const membershipRooms = [teamRoom(invitation.teamId)];

      if (conversationId) {
        membershipRooms.push(conversationRoom(conversationId));
      }

      io.in(userRoom(userId)).socketsJoin(membershipRooms);
      emitTeamInvitationChanged(
        io,
        invitation.teamId,
        invitation.inviteeId,
      );
      emitNotificationCreated(io, notification);
      emitTeamMembershipChanged(io, invitation.teamId, [userId]);
    }

    res.status(200).json(invitation);
  } catch (error) {
    handleTeamInvitationError(error, res, next);
  }
}

export async function refuseTeamInvitation(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const userId = getAuthenticatedUserId(req, res);

  if (!userId) {
    return;
  }

  const invitationIdResult = refuseTeamInvitationValidator.safeParse(
    req.params.invitationId,
  );

  if (!invitationIdResult.success) {
    res.status(400).json({ message: "Invalid invitation ID" });
    return;
  }

  try {
    const { notification, ...invitation } = await refuseTeamInvitationService(
      invitationIdResult.data,
      userId,
    );

    const io = req.app.get("io") as Server | undefined;
    if (io) {
      emitTeamInvitationChanged(
        io,
        invitation.teamId,
        invitation.inviteeId,
      );
      emitNotificationCreated(io, notification);
    }

    res.status(200).json(invitation);
  } catch (error) {
    handleTeamInvitationError(error, res, next);
  }
}

export async function resendTeamInvitation(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const userId = getAuthenticatedUserId(req, res);

  if (!userId) {
    return;
  }

  const invitationIdResult = resendTeamInvitationValidator.safeParse(
    req.params.invitationId,
  );

  if (!invitationIdResult.success) {
    res.status(400).json({ message: "Invalid invitation ID" });
    return;
  }

  try {
    const invitation = await resendTeamInvitationService(
      invitationIdResult.data,
      userId,
    );

    const io = req.app.get("io") as Server | undefined;
    if (io) {
      emitTeamInvitationChanged(
        io,
        invitation.teamId,
        invitation.inviteeId,
      );
    }

    res.status(200).json(invitation);
  } catch (error) {
    handleTeamInvitationError(error, res, next);
  }
}

export async function cancelTeamInvitation(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const userId = getAuthenticatedUserId(req, res);

  if (!userId) {
    return;
  }

  const invitationIdResult = teamInvitationIdValidator.safeParse(
    req.params.invitationId,
  );

  if (!invitationIdResult.success) {
    res.status(400).json({ message: "Invalid invitation ID" });
    return;
  }

  try {
    const { notification, ...invitation } = await cancelTeamInvitationService(
      invitationIdResult.data,
      userId,
    );

    const io = req.app.get("io") as Server | undefined;
    if (io) {
      emitTeamInvitationChanged(
        io,
        invitation.teamId,
        invitation.inviteeId,
      );
      emitNotificationCreated(io, notification);
    }

    res.status(204).send();
  } catch (error) {
    handleTeamInvitationError(error, res, next);
  }
}
