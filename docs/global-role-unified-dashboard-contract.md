# Global roles and unified dashboard contract

Status: **confirmed product contract**. This document defines the behavior for
the Advanced Permissions work. It is the source of truth for the following
implementation tasks; it does not claim that the Admin Access Request workflow
or Admin Console already exists.

## Role namespaces

TeamRoom has two separate permission scopes. They must not be merged or used
as substitutes for each other.

The scopes can overlap: for example, an account may be a global `USER` and a
`MANAGER` in one team, or a global `ADMIN` and a `MEMBER` in another team.

### Global account roles

- `USER` is the default role for every newly created Email or 42 account.
- `SUPER_ADMIN` is the System Admin role. It alone can open the Admin Console,
  review Admin access requests, and manage platform accounts.
- `ADMIN` is the approved Admin role. It is granted only when a
  `SUPER_ADMIN` approves an Admin Access Request. It keeps the existing team
  creation and team-administration behavior, but it cannot administer the
  platform.
- A client-provided role during registration, login, or 42 OAuth never grants
  privileges.
- Logging in never replaces the role already stored for an existing account.

`MODERATOR` and `GUEST` currently exist in the Prisma enum, but they are not
part of this new request-and-approval workflow and must not appear as public
registration choices. Their migration or removal is a separate audited task;
they must not be removed implicitly while implementing this contract.

### Team roles

- A team is controlled by the team Admin referenced by `Team.adminId`. That
  account may have the global `ADMIN` or `SUPER_ADMIN` role.
- `MANAGER` and `MEMBER` are roles inside one specific team, represented by an
  active `TeamMember` row.
- A team role never promotes the account to global `ADMIN`.
- A global `ADMIN` does not automatically become a manager or member of every
  team and does not automatically receive access to every team.

The existing [Part B team-access contract](./part-b-team-membership-contract.md)
remains authoritative for team visibility, invitations, membership, history,
tasks, chat, and sockets.

## Account creation and promotion

1. Email registration creates a `USER` account.
2. A new 42 OAuth account is created as `USER`.
3. An existing account keeps its stored global role when it signs in.
4. Registration and login contain no role selector.
5. An authenticated `USER` may later submit an Admin Access Request.
6. Submitting a request does not change any permission.
7. Only an existing authenticated `SUPER_ADMIN` may approve or reject it.
8. Approval changes the request and the account role together in one database
   transaction.
9. Rejection or cancellation leaves the account as `USER`.

The seed keeps one controlled bootstrap `SUPER_ADMIN` so the first request can
be reviewed. Public registration is never a bootstrap mechanism.

## Unified dashboard

All authenticated accounts use the same application shell, navigation,
responsive layout, visual system, and shared pages. TeamRoom must not maintain
separate USER and ADMIN dashboards.

Shared pages include Home, My Tasks, Teams, Invitations, Team History,
Messages, People, Profile, and the team pages that the current user is allowed
to open. Components are reused; authorized controls are conditionally rendered
inside those components.

The only new role-specific destination is the Admin Console. Its link and
route are available only to global `SUPER_ADMIN` accounts. The backend remains the
authoritative security boundary: hiding a button or route link is not an
authorization check.

## Capability matrix

| Capability | `USER` | Global `ADMIN` | `SUPER_ADMIN` | Team `MANAGER` | Team `MEMBER` |
|---|---:|---:|---:|---:|---:|
| Use the shared authenticated dashboard | Yes | Yes | Yes | Yes | Yes |
| Submit an Admin Access Request | Yes | No | No | Depends on global role | Depends on global role |
| Open the Admin Console | No | No | Yes | Only if also `SUPER_ADMIN` | Only if also `SUPER_ADMIN` |
| Review Admin Access Requests | No | No | Yes | Only if also `SUPER_ADMIN` | Only if also `SUPER_ADMIN` |
| Manage platform users | No | No | Yes | Only if also `SUPER_ADMIN` | Only if also `SUPER_ADMIN` |
| Create a team | No | Yes | Yes | Only if also global `ADMIN`/`SUPER_ADMIN` | Only if also global `ADMIN`/`SUPER_ADMIN` |
| Control a team as its `adminId` | No | Yes, for controlled teams | Yes, for controlled teams | No | No |
| Invite users inside a team | No by global role | For controlled teams | For controlled teams | Yes, for managed teams | No |
| Remove a normal team member | No by global role | For controlled teams | For controlled teams | Yes, for managed teams | No |
| Access team data | Active relationship required | Active relationship required | Active relationship required | Yes, for that team | Yes, for that team |

“Active relationship” means the current user is the team's `adminId` or has an
active `MANAGER`/`MEMBER` membership. Historical membership and invitations do
not grant access.

## System Admin safety invariants

- A `USER` cannot approve their own request or call Admin endpoints.
- The frontend must not send or trust a requested global role during signup or
  login.
- Every Admin endpoint must enforce authorization on the backend.
- The platform must retain at least one active System Admin.
- The last System Admin cannot be deleted or demoted.
- Reviewing the same request twice must fail without changing the account.
- Pending, rejected, or cancelled requests grant no additional permissions.
- Role changes must refresh the current-user and authorization-dependent cache
  state before the UI exposes new controls.

## UI rules

- USER, ADMIN, and SUPER_ADMIN pages keep the existing TeamRoom design.
- Shared components and routes are not duplicated by role.
- Admin Console controls are shown only when the current authenticated user is
  a `SUPER_ADMIN`. Team creation controls remain available to `ADMIN` and
  `SUPER_ADMIN` accounts.
- Team controls continue to use permissions returned for the current team,
  rather than inferring access from the global role in the browser.
- A USER's Admin request belongs in the existing Profile/Account area.
- Request review and platform-user management belong in the Admin Console.
- Validation errors appear next to their fields; authorization and action
  failures remain form-level messages.

## Out of scope for this contract

- Emailing or messaging users about Admin requests.
- Replacing the existing dashboard or making a second Admin dashboard.
- Changing team invitation, membership-history, task, chat, or socket behavior.
- Granting team access solely because an account is a global `ADMIN`.
- Using team `MANAGER` as a platform-administration role.
- Removing legacy `MODERATOR` or `GUEST` data without a dedicated migration.

## Acceptance criteria

This contract is satisfied when:

1. every new Email and 42 account starts as `USER`;
2. no public authentication flow offers or accepts an effective ADMIN choice;
3. USER and ADMIN accounts enter the same dashboard and shared routes;
4. only SUPER_ADMIN accounts see and can open the Admin Console;
5. only a SUPER_ADMIN review action can promote a USER to ADMIN;
6. team visibility and team-level permissions still follow the existing Part B
   contract; and
7. automated tests cover role escalation, request review, last-Admin safety,
   route protection, and Part B regressions.
