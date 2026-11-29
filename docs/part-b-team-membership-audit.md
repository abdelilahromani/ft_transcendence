# Part B: current team-membership flow audit

Audit date: **2026-11-27**. This is the historical, pre-implementation audit
for the [My Teams and Team History contract](./part-b-team-membership-contract.md).
It intentionally records the old behavior that existed before Tasks 3–21.
The final implementation uses only `GET /api/teams` for active teams;
`GET /api/teams/directory` is obsolete and returns `404`.

## Executive result

The repository currently has two different team-list behaviors:

- `GET /api/teams` already returns only teams controlled by the current user or
  represented by a current membership. The sidebar uses this endpoint.
- `GET /api/teams/directory` returns every team in the database. The main Teams
  page uses this endpoint and labels itself as a platform directory.

Leave and removal correctly revoke database and live socket access. They also
remove the previous invitation so the user can be invited again. They do not
write any historical membership record because no history model exists yet.

## Current flow map

| Flow | API and service | Database result | Socket result | Frontend cache result | Contract status |
|---|---|---|---|---|---|
| Sidebar team list | `GET /api/teams` → `getUserTeamsService` | Reads teams where `adminId` matches or a `TeamMember` exists | None | `['teams','list']` | Already matches My Teams |
| Main Teams page | `GET /api/teams/directory` → `getTeamDirectoryService` | Reads every team, plus current-user access metadata | None | `['teams','directory']` | Does not match My Teams |
| Accept invitation | `PATCH /api/team-invitations/:id/accept` | Transaction changes `PENDING` to `ACCEPTED` and creates `MEMBER` | Joins team and team-conversation rooms | Refreshes received/team invitations and all current team queries | Matches current-access rule; no history involved |
| Leave team | `DELETE /api/teams/:teamId/members/me` | Transaction deletes membership and old invitation | Leaves team and team-conversation rooms | Removes team detail cache, invalidates list and directory | Revokes access; history missing |
| Remove member | `DELETE /api/teams/:teamId/members/:userId` | Transaction deletes membership and old invitation | Target user's sockets leave team and conversation rooms | Invalidates detail, members, list, directory, and the team's invitation list | Revokes access and permits re-invite; history missing |
| Re-invite | `POST /api/teams/:teamId/invitations` | Creates a new `PENDING` invitation after removal cleanup | None until acceptance | Refreshes the team's invitation list | Working |

## 1. Team listing

### Personal list used by the sidebar

[`getUserTeamsService`](../backend/src/services/team.service.ts) queries with:

```text
adminId = currentUserId
OR members.some(userId = currentUserId)
```

It then builds the effective access context and drops any result that does not
grant current access. [`GET /api/teams`](../backend/src/routes/team.routes.ts)
exposes that result. [`AppSidebar`](../frontend/src/components/layout/AppSidebar.tsx)
loads it through `useTeams()` and `['teams','list']`.

This is already the confirmed My Teams inclusion rule.

### Global directory used by the page

[`getTeamDirectoryService`](../backend/src/services/team.service.ts) has no team
`where` filter. It reads all teams, reads the current user's memberships in a
second query, and attaches `isTeamAdmin`, `role`, permissions, member totals,
open-task totals, and up to four member previews.

[`Teams.tsx`](../frontend/src/pages/app/Teams.tsx) calls
`useTeamDirectory()`, uses `['teams','directory']`, and describes the page as
“Team directory” and “Browse every TeamRoom workspace.” Unrelated rows are
visible as “Not a member” and cannot be opened.

This is the main listing gap. The backend already has the correct access
filter in `getUserTeamsService`; the directory response additionally contains
the member-preview and open-task display fields that the current page needs.

Existing tests deliberately confirm both behaviors:

- [`team-access-behavior.test.ts`](../backend/tests/team-access-behavior.test.ts)
  expects `/api/teams` to exclude pending, refused, unrelated, and unrelated
  global-admin users.
- The same test expects `/api/teams/directory` to include an unrelated team
  with no permissions.
- [`team-memberships.test.ts`](../backend/tests/team-memberships.test.ts)
  expects an outsider to find the team in the directory.

Those directory assertions must change when My Teams replaces the global
directory behavior.

## 2. Leave flow

[`TeamManagement`](../frontend/src/components/teams/TeamManagement.tsx) shows
Leave to a non-admin team member. Confirmation awaits `useLeaveTeam()` and
navigates to `/app/teams` only after the mutation succeeds.

The backend flow is:

1. validate authentication and `teamId`;
2. resolve the team conversation before access is removed;
3. verify that the caller has a `TeamMember` row;
4. in one transaction, delete the membership and all invitation rows for that
   user/team pair;
5. remove every active socket in the user's personal room from the team and
   team-conversation rooms;
6. return `204`.

The frontend removes the detail-query subtree and invalidates the personal
list and directory. It does not invalidate the received-invitations query even
though the server deleted the accepted invitation. That cache can remain stale
until its next normal refetch. No history query exists to refresh.

The controlling team admin cannot use this flow because the admin is
represented by `Team.adminId`, not a `TeamMember` row. The UI gives that user
Delete Team instead.

## 3. Member-removal flow

The Members page derives the remove control from server permissions and the
target role:

- the controlling team admin can remove managers and members;
- a manager can remove normal members only;
- a member cannot remove anyone;
- self-removal must use the leave endpoint;
- the controlling team admin cannot be removed.

After the permission checks, `removeMembershipAndInvitation()` deletes the
membership and invitation together. The controller then removes the target's
active sockets from the team and conversation rooms and returns `204`.

`useRemoveTeamMember()` invalidates:

- exact team detail;
- exact team-member list;
- personal team list;
- team directory;
- exact team invitation list.

This makes the removed user available in the invitation selector again for
the manager/admin performing the removal. The removed user's own browser cache
is not remotely invalidated; server authorization and socket-room removal are
still immediate, and a later protected request is denied.

## 4. Invitation flow

Sending is allowed only when the access context grants
`canManageInvitations`, currently the controlling team admin or a manager. The
service rejects self-invites, missing users, current members, duplicate pending
invitations, and any other surviving invitation for the same team/user pair.
The database also has a unique `(teamId, inviteeId)` constraint.

Acceptance is transactional:

1. require the invitation owner and `PENDING` status;
2. confirm that no membership already exists;
3. atomically update the invitation to `ACCEPTED`;
4. create a `MEMBER` row;
5. return the accepted invitation and team-conversation ID.

Only after commit does the controller join active user sockets to the team and
conversation rooms. The frontend refreshes both invitation views and all team
collections/detail/member queries. The team therefore appears in both the
sidebar and current directory after acceptance.

Refusal changes only the invitation to `REFUSED`. Resend changes a refused
invitation back to `PENDING`. Cancel/delete removes pending or refused
invitations; an accepted invitation cannot be deleted through the invitation
endpoint. Leave/removal cleanup is the separate path that removes an accepted
invitation after membership ends.

The member selector currently excludes the controlling admin, all current
members, and every user present in the loaded team-invitation list. Removal
must therefore refresh that invitation query as well as the member query.

## 5. TanStack Query cache inventory

The app uses TanStack Query with `staleTime: 30_000` and query retry `1`.

| Key | Consumer | Source |
|---|---|---|
| `['teams','list']` | Sidebar | `GET /api/teams` |
| `['teams','directory']` | Main Teams page | `GET /api/teams/directory` |
| `['teams','detail',teamId]` | Overview and Members permissions/header | `GET /api/teams/:teamId` |
| `['teams','detail',teamId,'members']` | Members list | `GET /api/teams/:teamId/members` |
| `['team-invitations','team',teamId]` | Team invitation management | `GET /api/teams/:teamId/invitations` |
| `['team-invitations','received']` | Invitations page/sidebar count | `GET /api/team-invitations/me` |

There is no history key. The later history implementation needs its own key
instead of overloading a team or invitation key.

## 6. Security and realtime findings

- Detail, members, tasks, chat, conversation, and socket restoration rely on
  current team admin/current membership checks; a future history row must not
  be added to any of those checks.
- Acceptance grants socket rooms only after the database transaction commits.
- Leave/removal revoke rooms only after the database transaction commits.
- A stale React cache can display old text temporarily, but it cannot grant a
  successful protected API request.
- [`team-invitation-socket-access.test.ts`](../backend/tests/team-invitation-socket-access.test.ts)
  covers room access after acceptance.
- [`team-membership-socket-rooms.test.ts`](../backend/tests/team-membership-socket-rooms.test.ts)
  covers room removal after membership changes.
- [`socket-membership-reconnect.test.ts`](../backend/tests/socket-membership-reconnect.test.ts)
  confirms that reconnect restores only current rooms.

## 7. Gaps carried into the next tasks

1. No `TeamMembershipHistory` model or end-reason enum exists.
2. Leave/removal cannot persist the previous role, joined time, end time,
   reason, or remover.
3. The main Teams page uses the global directory instead of the already-valid
   personal inclusion rule.
4. The page copy and `aria-label="All teams"` describe a global directory.
5. No history route, service, validator/type, API helper, query key, hook, or
   page exists.
6. Leave does not explicitly refresh the received-invitations cache after its
   accepted invitation is deleted.
7. No test yet distinguishes My Teams from Team History because Team History
   is not implemented.
8. Team-deletion behavior for existing history remains deferred to Task 18.

## Audit conclusion

The current authorization boundary is suitable for the confirmed contract:
only `Team.adminId` and active `TeamMember` rows grant access. The remaining
work should preserve that boundary, reuse the personal-list filter, introduce
history as read-only data, and remove the global-directory behavior from the
main Teams page.
