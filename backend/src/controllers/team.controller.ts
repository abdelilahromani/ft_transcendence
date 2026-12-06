import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import {
  createTeamValidator,
  teamIdValidator,
  teamMemberIdValidator,
  updateTeamMemberRoleValidator,
  updateTeamValidator,
} from "../validators/team.validator";
import {
  createTeamService,
  deleteTeamService,
  getTeamMembersService,
  getTeamService,
  getUserTeamsService,
  leaveTeamService,
  removeTeamMemberService,
  TeamAdminRequiredError,
  TeamAdminRemovalProtectedError,
  TeamAccessDeniedError,
  TeamManagementDeniedError,
  TeamNameAlreadyExistsError,
  TeamMemberNotFoundError,
  TeamMemberRemovalDeniedError,
  TeamNotFoundError,
  TeamRoleAssignmentDeniedError,
  TeamSelfRemovalError,
  updateTeamService,
  updateTeamMemberRoleService,
  UserNotFoundError,
} from "../services/team.service";
import type { Server } from "socket.io";
import { userRoom } from "../sockets/presence.socket";
import {
  emitTeamMembershipChanged,
  emitTeamUpdated,
  teamRoom,
} from "../sockets/team.socket";
import { conversationRoom } from "../sockets/conversation.socket";
import { getTeamConversationIdService } from "../services/conversation.service";
import { getTeamHistoryService } from "../services/team-membership-history.service";
import { emitNotificationCreated } from "../sockets/notification.socket";

export async function getTeamHistory(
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
    const history = await getTeamHistoryService(userId);
    res.status(200).json({ history });
  } catch (error) {
    next(error);
  }
}

export async function leaveTeam(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const userId = req.auth?.userId;

  if (!userId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const result = teamIdValidator.safeParse(req.params.teamId);

  if (!result.success) {
    res.status(400).json({ message: "Invalid team ID" });
    return;
  }

  try {
    const conversationId =
      await getTeamConversationIdService(result.data);

    const notification = await leaveTeamService(result.data, userId);

    const io = req.app.get("io") as Server | undefined;

    if (io) {
      const targetUserRoom = userRoom(userId);

      io.in(targetUserRoom).socketsLeave(
        teamRoom(result.data),
      );

      if (conversationId) {
        io.in(targetUserRoom).socketsLeave(
          conversationRoom(conversationId),
        );
      }

      emitTeamMembershipChanged(io, result.data, [userId]);
      if (notification) emitNotificationCreated(io, notification);
    }

    res.status(204).send();
  } catch (error) {
    if (error instanceof TeamNotFoundError || error instanceof TeamMemberNotFoundError) {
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

export async function removeTeamMember(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const currentUserId = req.auth?.userId;

  if (!currentUserId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const teamIdResult = teamIdValidator.safeParse(req.params.teamId);
  const userIdResult = teamMemberIdValidator.safeParse(req.params.userId);

  if (!teamIdResult.success || !userIdResult.success) {
    res.status(400).json({ message: "Invalid team or user ID" });
    return;
  }

  try {
    const conversationId =
      await getTeamConversationIdService(teamIdResult.data);

    const notification = await removeTeamMemberService(
      teamIdResult.data,
      userIdResult.data,
      currentUserId,
    );

    const io = req.app.get("io") as Server | undefined;

    if (io) {
      const targetUserRoom = userRoom(userIdResult.data);

      io.in(targetUserRoom).socketsLeave(
        teamRoom(teamIdResult.data),
      );

      if (conversationId) {
        io.in(targetUserRoom).socketsLeave(
          conversationRoom(conversationId),
        );
      }

      emitTeamMembershipChanged(io, teamIdResult.data, [
        userIdResult.data,
      ]);
      if (notification) emitNotificationCreated(io, notification);
    }

    res.status(204).send();
  } catch (error) {
    if (
      error instanceof TeamSelfRemovalError
    ) {
      res.status(400).json({ message: error.message });
      return;
    }

    if (
      error instanceof TeamNotFoundError ||
      error instanceof TeamMemberNotFoundError
    ) {
      res.status(404).json({ message: error.message });
      return;
    }

    if (
      error instanceof TeamAccessDeniedError ||
      error instanceof TeamMemberRemovalDeniedError ||
      error instanceof TeamAdminRemovalProtectedError
    ) {
      res.status(403).json({ message: error.message });
      return;
    }

    next(error);
  }
}

export async function updateTeamMemberRole(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const currentUserId = req.auth?.userId;

  if (!currentUserId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const teamIdResult = teamIdValidator.safeParse(req.params.teamId);
  const userIdResult = teamMemberIdValidator.safeParse(req.params.userId);

  if (!teamIdResult.success || !userIdResult.success) {
    res.status(400).json({ message: "Invalid team or user ID" });
    return;
  }

  const dataResult = updateTeamMemberRoleValidator.safeParse(req.body);

  if (!dataResult.success) {
    res.status(400).json({
      message: "Invalid member role",
      errors: z.flattenError(dataResult.error),
    });
    return;
  }

  try {
    const { notification, ...member } = await updateTeamMemberRoleService(
      teamIdResult.data,
      userIdResult.data,
      currentUserId,
      dataResult.data,
    );

    const io = req.app.get("io") as Server | undefined;
    if (io) {
      emitTeamMembershipChanged(io, teamIdResult.data, [
        userIdResult.data,
      ]);
      if (notification) emitNotificationCreated(io, notification);
    }

    res.status(200).json(member);
  } catch (error) {
    if (
      error instanceof TeamNotFoundError ||
      error instanceof TeamMemberNotFoundError
    ) {
      res.status(404).json({ message: error.message });
      return;
    }

    if (
      error instanceof TeamAccessDeniedError ||
      error instanceof TeamRoleAssignmentDeniedError
    ) {
      res.status(403).json({ message: error.message });
      return;
    }

    next(error);
  }
}

export async function getTeamMembers(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const userId = req.auth?.userId;

  if (!userId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const result = teamIdValidator.safeParse(req.params.teamId);

  if (!result.success) {
    res.status(400).json({ message: "Invalid team ID" });
    return;
  }

  try {
    const members = await getTeamMembersService(
      result.data,
      userId,
    );
    res.set("Cache-Control", "private, no-store").status(200).json({ members });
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

export async function deleteTeam(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const userId = req.auth?.userId;

  if (!userId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const result = teamIdValidator.safeParse(req.params.teamId);

  if (!result.success) {
    res.status(400).json({ message: "Invalid team ID" });
    return;
  }

  try {
    const deletedTeam = await deleteTeamService(
      result.data,
      userId,
    );

    const io = req.app.get("io") as Server | undefined;

    if (io) {
      const memberRooms = deletedTeam.memberIds.map(
        (memberId) => userRoom(memberId),
      );

      io.to(memberRooms).emit("team:deleted", {
        teamId: deletedTeam.teamId,
      });
      for (const notification of deletedTeam.notifications) {
        emitNotificationCreated(io, notification);
      }

      io.in(memberRooms).socketsLeave(
        teamRoom(deletedTeam.teamId),
      );

      if (deletedTeam.conversationId) {
        io.in(memberRooms).socketsLeave(
          conversationRoom(deletedTeam.conversationId),
        );
      }
    }

    res.status(204).send();
  } catch (error) {
    if (error instanceof TeamNotFoundError) {
      res.status(404).json({ message: error.message });
      return;
    }

    if (
      error instanceof TeamAccessDeniedError ||
      error instanceof TeamManagementDeniedError
    ) {
      res.status(403).json({ message: error.message });
      return;
    }

    next(error);
  }
}

export async function updateTeam(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const userId = req.auth?.userId;

  if (!userId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const teamIdResult = teamIdValidator.safeParse(req.params.teamId);

  if (!teamIdResult.success) {
    res.status(400).json({ message: "Invalid team ID" });
    return;
  }

  const dataResult = updateTeamValidator.safeParse(req.body);

  if (!dataResult.success) {
    res.status(400).json({
      message: "Invalid team data",
      errors: z.flattenError(dataResult.error),
    });
    return;
  }

  try {
    const { team, notifications, changed } = await updateTeamService(
      teamIdResult.data,
      userId,
      dataResult.data,
    );

    const io = req.app.get("io") as Server | undefined;
    if (io && changed) {
      emitTeamUpdated(io, teamIdResult.data);
      for (const notification of notifications) {
        emitNotificationCreated(io, notification);
      }
    }

    res.status(200).json(team);
  } catch (error) {
    if (error instanceof TeamNameAlreadyExistsError) {
      res.status(409).json({
        message: error.message,
        details: { fieldErrors: { name: [error.message] } },
      });
      return;
    }

    if (error instanceof TeamNotFoundError) {
      res.status(404).json({ message: error.message });
      return;
    }

    if (
      error instanceof TeamAccessDeniedError ||
      error instanceof TeamManagementDeniedError
    ) {
      res.status(403).json({ message: error.message });
      return;
    }

    next(error);
  }
}

export async function getTeam(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const userId = req.auth?.userId;

  if (!userId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const result = teamIdValidator.safeParse(req.params.teamId);

  if (!result.success) {
    res.status(400).json({ message: "Invalid team ID" });
    return;
  }

  try {
    const team = await getTeamService(result.data, userId);
    res.set("Cache-Control", "private, no-store").status(200).json(team);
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
    const teams = await getUserTeamsService(userId);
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
  const userId = req.auth?.userId;

  if (!userId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const result = createTeamValidator.safeParse(req.body);

  if (!result.success) {
    res.status(400).json({
      message: "Invalid team data",
      errors: z.flattenError(result.error),
    });
    return;
  }

  try {
    const team = await createTeamService(userId, result.data);
    const io = req.app.get("io") as Server | undefined;

    io?.in(userRoom(userId)).socketsJoin(teamRoom(team.id));
    if (io) {
      emitTeamMembershipChanged(io, team.id, [userId]);
    }
    res.status(201).json(team);
  } catch (error) {
    if (error instanceof TeamNameAlreadyExistsError) {
      res.status(409).json({
        message: error.message,
        details: { fieldErrors: { name: [error.message] } },
      });
      return;
    }

    if (error instanceof UserNotFoundError) {
      res.status(404).json({ message: error.message });
      return;
    }

    if (error instanceof TeamAdminRequiredError) {
      res.status(403).json({ message: error.message });
      return;
    }

    next(error);
  }
}
