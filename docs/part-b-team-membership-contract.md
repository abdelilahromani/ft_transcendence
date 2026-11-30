# Part B: My Teams and Team History contract

Status: **confirmed product contract**. This document defines the required
Part B behavior. The leave/remove and re-invitation invariants below are the
acceptance criteria for the `fix-teams-problems` work.

## Terms

- **Team admin**: the user referenced by `Team.adminId`. A global `ADMIN` does
  not automatically administer or see every team.
- **Active membership**: a current `TeamMember` row whose role is `MANAGER` or
  `MEMBER`.
- **Ended membership**: a previous active membership that ended because the
  user left or was removed.
- **Invitation**: a request to join a team. An invitation is not membership and
  never grants team access by itself.

## My Teams

My Teams is the user's current workspace list, not a platform-wide directory.
A team is included when at least one of these rules is true:

1. `team.adminId === currentUser.id`;
2. the current user has an active `MANAGER` membership in the team;
3. the current user has an active `MEMBER` membership in the team.

A team is not included only because:

- it exists on TeamRoom;
- the current user has the global `ADMIN` role;
- the user has a `PENDING` or `REFUSED` invitation;
- the user previously left the team;
- an admin or manager previously removed the user.

An invited team appears in My Teams only after the user accepts the invitation
and the backend creates an active `TeamMember` row. A team disappears from My
Teams immediately after a successful leave or removal. The controlling team
admin remains in My Teams through `Team.adminId`; that user does not need a
duplicate `TeamMember` row.

## Team History

Team History is a separate, read-only list of ended membership periods. It is
not a source of authorization.

Each history entry records:

- the user and team;
- the previous team role (`MANAGER` or `MEMBER`);
- when that membership started;
- when it ended;
- why it ended: `LEFT` or `REMOVED`;
- who ended it when the reason is `REMOVED`.

`LEFT` means the member used the leave action. `REMOVED` means an authorized
team admin or manager removed the member. Pending and refused invitations do
not create history entries because no membership started.

History entries do not grant access to the team overview, members, tasks,
chat, conversations, sockets, or management actions. Those checks continue to
use `Team.adminId` and active `TeamMember` rows only.

If a former member later accepts a new invitation, the team returns to My
Teams as a new active membership. The earlier ended period remains in Team
History.

Team History and invitation history are different records:

- Team History preserves an ended membership period after `LEFT` or `REMOVED`.
- A previously accepted invitation is deleted when that membership ends.
- The deleted accepted invitation must not remain in the recipient's
  Invitations history and must not render an **Open team** action.
- Keeping the Team History entry does not make the old invitation active and
  does not prevent a new invitation.

An **Open team** action may be rendered only when the current user still has
current access through `Team.adminId` or an active `TeamMember` row. An old
`ACCEPTED` invitation alone is never enough to render the action or authorize
the request.

## State transitions

| Event | My Teams | Team History | Access |
|---|---|---|---|
| Invitation sent | Team absent | No entry | None |
| Invitation refused | Team absent | No entry | None |
| Invitation accepted | Team present | No ended entry | Granted as `MEMBER` |
| Active member promoted/demoted | Team present | No ended entry | Uses the new active role |
| Member leaves | Team removed | Add `LEFT` entry | Revoked |
| Admin/manager removes member | Team removed | Add `REMOVED` entry | Revoked |
| Former member is invited again | Team absent until acceptance | Previous entry retained | None while invitation is `PENDING` |
| Former member accepts a later invitation | Team present again | Previous entry retained | Granted as `MEMBER` |

## Leave and removal end-state invariants

A successful leave or removal must finish with all of these conditions true:

1. no active `TeamMember` row exists for the ended user/team pair;
2. exactly one new ended-membership history entry represents that membership
   period, with the correct previous role, joined time, end time, reason, and
   remover when applicable;
3. no old `TeamInvitation` row remains for that user/team pair, including an
   `ACCEPTED` row;
4. current team access is denied immediately by HTTP authorization and socket
   membership;
5. the team is absent from My Teams and the sidebar for the ended user;
6. the team is present only in Team History for the ended user;
7. the user is eligible to receive a new invitation from an authorized team
   admin or manager.

The user selector must derive eligibility from current state. It excludes the
team admin, active members, and users who already have a relevant pending
invitation. An obsolete accepted invitation must not hide a former member from
the selector.

The same end-state applies whether the membership ended through the member's
Leave action or an authorized Admin/Manager Remove action. The only history
difference is `LEFT` versus `REMOVED` and the presence of `endedById`.

## Authorization boundaries

- A historical relationship must never satisfy a team-access check.
- A global `ADMIN` sees a team only when they control it through `adminId` or
  also have an active membership.
- A `MANAGER` or `MEMBER` sees only teams represented by their active
  memberships.
- Sidebar team links and My Teams must use the same current-team inclusion
  rule.
- Invitation inbox data stays on the Invitations page and does not make a team
  current or historical.

## Transaction boundary

Leave and removal must each be one database transaction:

1. read the active membership data needed for the history entry;
2. create the ended-membership history record;
3. delete the active membership;
4. clear the old invitation record so a later invitation can be sent.

After the transaction succeeds, active sockets must lose team and conversation
rooms, and the frontend must refresh My Teams, Team History, members, and
invitation queries for both the actor and affected user. The sidebar and
received-invitation history must also stop advertising access to the ended
team. A failed transaction must not create partial history or partially revoke
access.

Frontend cache state is presentation only. A stale cache must never restore
server access. After a successful leave/removal event, cache invalidation or a
targeted update must remove the old team and accepted invitation without
requiring logout or a hard refresh.

## Deleted teams

An ended-membership history entry survives deletion of its original team. The
entry stores an immutable snapshot of the original team ID, name, and
description, and the history API marks it with `isDeleted: true`. It remains
read-only and never restores access or provides a link to deleted resources.

Deleting a team does not mislabel its currently active memberships as `LEFT`
or `REMOVED`; those reasons are reserved for explicit leave and removal
actions. This contract preserves history periods that had already ended before
the team was deleted.
