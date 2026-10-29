import type { NextFunction, Request, Response } from "express";
import {
  addTeamMemberValidator,
  createTeamValidator,
  teamIdValidator,
  teamMemberIdValidator,
  transferTeamOwnershipValidator,
  updateTeamMemberRoleValidator,
  updateTeamValidator,
} from "../validators/team.validator";
import {
  addTeamMemberService,
  createTeamService,
  deleteTeamService,
  getTeamMembersService,
  getTeamService,
  getUserTeamsService,
  leaveTeamService,
  removeTeamMemberService,
  TeamAccessDeniedError,
  TeamMemberAlreadyExistsError,
  TeamMemberNotFoundError,
  TeamMemberRemovalDeniedError,
  TeamManagerRequiredError,
  TeamNotFoundError,
  TeamGuestOwnershipError,
  TeamOwnerLeaveError,
  TeamOwnershipAlreadyAssignedError,
  TeamOwnerRequiredError,
  TeamOwnerRemovalProtectedError,
  TeamOwnerRoleProtectedError,
  TeamSelfRemovalError,
  transferTeamOwnershipService,
  updateTeamService,
  updateTeamMemberRoleService,
  UserNotFoundError,
} from "../services/team.service";

export async function transferTeamOwnership(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const teamIdResult = teamIdValidator.safeParse(req.params.teamId);

  if (!teamIdResult.success) {
    res.status(400).json({ message: "Invalid team ID" });
    return;
  }

  const dataResult = transferTeamOwnershipValidator.safeParse(req.body);

  if (!dataResult.success) {
    res.status(400).json({
      message: "Invalid ownership data",
      errors: dataResult.error.flatten(),
    });
    return;
  }

  try {
    const ownership = await transferTeamOwnershipService(
      teamIdResult.data,
      res.locals.userId,
      dataResult.data,
    );
    res.status(200).json(ownership);
  } catch (error) {
    if (
      error instanceof TeamOwnershipAlreadyAssignedError ||
      error instanceof TeamGuestOwnershipError
    ) {
      res.status(409).json({ message: error.message });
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
      error instanceof TeamOwnerRequiredError
    ) {
      res.status(403).json({ message: error.message });
      return;
    }

    next(error);
  }
}

export async function leaveTeam(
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
    await leaveTeamService(result.data, res.locals.userId);
    res.status(204).send();
  } catch (error) {
    if (error instanceof TeamOwnerLeaveError) {
      res.status(400).json({ message: error.message });
      return;
    }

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

export async function removeTeamMember(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const teamIdResult = teamIdValidator.safeParse(req.params.teamId);
  const userIdResult = teamMemberIdValidator.safeParse(req.params.userId);

  if (!teamIdResult.success || !userIdResult.success) {
    res.status(400).json({ message: "Invalid team or user ID" });
    return;
  }

  try {
    await removeTeamMemberService(
      teamIdResult.data,
      userIdResult.data,
      res.locals.userId,
    );
    res.status(204).send();
  } catch (error) {
    if (
      error instanceof TeamOwnerRemovalProtectedError ||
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
      error instanceof TeamMemberRemovalDeniedError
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
      errors: dataResult.error.flatten(),
    });
    return;
  }

  try {
    const member = await updateTeamMemberRoleService(
      teamIdResult.data,
      userIdResult.data,
      res.locals.userId,
      dataResult.data,
    );
    res.status(200).json(member);
  } catch (error) {
    if (error instanceof TeamOwnerRoleProtectedError) {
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
      error instanceof TeamOwnerRequiredError
    ) {
      res.status(403).json({ message: error.message });
      return;
    }

    next(error);
  }
}

export async function addTeamMember(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const teamIdResult = teamIdValidator.safeParse(req.params.teamId);

  if (!teamIdResult.success) {
    res.status(400).json({ message: "Invalid team ID" });
    return;
  }

  const dataResult = addTeamMemberValidator.safeParse(req.body);

  if (!dataResult.success) {
    res.status(400).json({
      message: "Invalid member data",
      errors: dataResult.error.flatten(),
    });
    return;
  }

  try {
    const member = await addTeamMemberService(
      teamIdResult.data,
      res.locals.userId,
      dataResult.data,
    );
    res.status(201).json(member);
  } catch (error) {
    if (
      error instanceof TeamNotFoundError ||
      error instanceof UserNotFoundError
    ) {
      res.status(404).json({ message: error.message });
      return;
    }

    if (
      error instanceof TeamAccessDeniedError ||
      error instanceof TeamManagerRequiredError
    ) {
      res.status(403).json({ message: error.message });
      return;
    }

    if (error instanceof TeamMemberAlreadyExistsError) {
      res.status(409).json({ message: error.message });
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
  const result = teamIdValidator.safeParse(req.params.teamId);

  if (!result.success) {
    res.status(400).json({ message: "Invalid team ID" });
    return;
  }

  try {
    const members = await getTeamMembersService(
      result.data,
      res.locals.userId,
    );
    res.status(200).json({ members });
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
  const result = teamIdValidator.safeParse(req.params.teamId);

  if (!result.success) {
    res.status(400).json({ message: "Invalid team ID" });
    return;
  }

  try {
    await deleteTeamService(result.data, res.locals.userId);
    res.status(204).send();
  } catch (error) {
    if (error instanceof TeamNotFoundError) {
      res.status(404).json({ message: error.message });
      return;
    }

    if (
      error instanceof TeamAccessDeniedError ||
      error instanceof TeamOwnerRequiredError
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
  const teamIdResult = teamIdValidator.safeParse(req.params.teamId);

  if (!teamIdResult.success) {
    res.status(400).json({ message: "Invalid team ID" });
    return;
  }

  const dataResult = updateTeamValidator.safeParse(req.body);

  if (!dataResult.success) {
    res.status(400).json({
      message: "Invalid team data",
      errors: dataResult.error.flatten(),
    });
    return;
  }

  try {
    const team = await updateTeamService(
      teamIdResult.data,
      res.locals.userId,
      dataResult.data,
    );
    res.status(200).json(team);
  } catch (error) {
    if (error instanceof TeamNotFoundError) {
      res.status(404).json({ message: error.message });
      return;
    }

    if (
      error instanceof TeamAccessDeniedError ||
      error instanceof TeamOwnerRequiredError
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
