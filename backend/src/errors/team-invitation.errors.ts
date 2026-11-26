export class InvitationNotFoundError extends Error {
  constructor() {
    super("Team invitation not found");
    this.name = "InvitationNotFoundError";
  }
}

export class InvitationAlreadyPendingError extends Error {
  constructor() {
    super("A pending invitation already exists for this user and team");
    this.name = "InvitationAlreadyPendingError";
  }
}

export class InvitationAlreadyExistsError extends Error {
  constructor() {
    super("An invitation already exists for this user and team");
    this.name = "InvitationAlreadyExistsError";
  }
}

export class UserAlreadyMemberError extends Error {
  constructor() {
    super("User is already a member of this team");
    this.name = "UserAlreadyMemberError";
  }
}

export class InvitationNotPendingError extends Error {
  constructor() {
    super("Team invitation is not pending");
    this.name = "InvitationNotPendingError";
  }
}

export class InvitationNotRefusedError extends Error {
  constructor() {
    super("Only a refused team invitation can be resent");
    this.name = "InvitationNotRefusedError";
  }
}

export class InvitationCannotBeDeletedError extends Error {
  constructor() {
    super("An accepted team invitation cannot be deleted");
    this.name = "InvitationCannotBeDeletedError";
  }
}

export class InvitationAccessDeniedError extends Error {
  constructor() {
    super("You do not have permission to access this team invitation");
    this.name = "InvitationAccessDeniedError";
  }
}

export class CannotInviteYourselfError extends Error {
  constructor() {
    super("You cannot invite yourself to a team");
    this.name = "CannotInviteYourselfError";
  }
}
