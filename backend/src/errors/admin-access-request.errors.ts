export class AdminAccessRequesterNotFoundError extends Error {
  constructor() {
    super("User not found");
    this.name = "AdminAccessRequesterNotFoundError";
  }
}

export class AdminAccessRequestNotAllowedError extends Error {
  constructor() {
    super("Only USER accounts can request admin access");
    this.name = "AdminAccessRequestNotAllowedError";
  }
}

export class AdminAccessRequestAlreadyPendingError extends Error {
  constructor() {
    super("A pending admin access request already exists");
    this.name = "AdminAccessRequestAlreadyPendingError";
  }
}

export class AdminAccessRequestReasonRequiredError extends Error {
  constructor() {
    super("A reason is required");
    this.name = "AdminAccessRequestReasonRequiredError";
  }
}

export class AdminAccessRequestNotFoundError extends Error {
  constructor() {
    super("Admin access request not found");
    this.name = "AdminAccessRequestNotFoundError";
  }
}

export class AdminAccessRequestNotPendingError extends Error {
  constructor() {
    super("Admin access request is no longer pending");
    this.name = "AdminAccessRequestNotPendingError";
  }
}

export class AdminAccessRequestReviewDeniedError extends Error {
  constructor() {
    super("Only System Admins can review Admin access requests");
    this.name = "AdminAccessRequestReviewDeniedError";
  }
}

export class AdminAccessRequestSelfReviewError extends Error {
  constructor() {
    super("You cannot review your own Admin access request");
    this.name = "AdminAccessRequestSelfReviewError";
  }
}

export class AdminAccessRequesterNotEligibleError extends Error {
  constructor() {
    super("Requester is no longer eligible for Admin access");
    this.name = "AdminAccessRequesterNotEligibleError";
  }
}
