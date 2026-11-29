# Safe user deletion contract

System Admin user deletion is a permanent hard-delete operation.

## Authorization and blocking rules

- Only an authenticated global `SUPER_ADMIN` may call the Admin deletion
  endpoint.
- A System Admin cannot delete their own account through this endpoint.
- The final System Admin cannot be deleted.
- An account that still controls one or more teams through `Team.adminId`
  cannot be deleted. Those teams must be deleted or reassigned first.
- Permission, target, team-control, and final-Admin checks run inside the same
  serialized database transaction as the deletion.

## Data behavior

- Email-verification tokens, password-reset tokens, API keys, friendships, team
  memberships, invitations, the deleted user's membership history, and their
  own Admin access requests are removed through database cascades.
- Direct conversations involving the deleted account are deleted explicitly so
  no one-participant or zero-participant direct conversation remains.
- Team conversations remain; the deleted account loses its conversation
  membership and its authored messages are removed by the existing relations.
- Tasks assigned to or created by the account remain, with the user reference
  set to `null`.
- Teams originally created by the account remain when another Admin controls
  them, with `createdById` set to `null`.
- Membership history and Admin requests belonging to other accounts remain;
  `endedById` and `reviewedById` are set to `null` when they referenced the
  deleted account.

## Session and file cleanup

- Connected sockets for the deleted account are disconnected after commit.
- Old session JWTs stop working because HTTP and Socket.IO authentication verify
  that the referenced account still exists.
- A locally stored avatar is deleted after the database commit. Failure to
  remove the file is logged but does not roll back a completed account deletion.
