# Leave, removal, and re-invitation flow audit

Audit date: **2026-11-30**
Branch: **`fix-teams-problems`**
Status: **Task 2 complete — diagnosis only; no runtime fix is included here.**

## Reported problems

The teammate's report contains two user-visible problems after a member leaves
or is removed:

1. the old invitation still appears as `ACCEPTED`, displays **Open team**, and
   opens a page that correctly denies access;
2. the former member no longer appears in the invitation user selector and
   cannot be invited again.

The Team History entry itself is not a defect. An ended membership is expected
to remain there as a read-only `LEFT` or `REMOVED` period.

## Reproduction result on the current branch

The reported inconsistent state was **not reproducible through the current
normal backend flow**:

- the focused `backend/tests/team-memberships.test.ts` test passed inside the
  running backend container;
- it covered Remove → invitation cleanup → re-invite → accept, followed by
  Leave → invitation cleanup → re-invite → accept;
- a read-only consistency query against the running PostgreSQL container found
  zero `ACCEPTED` invitations without an active membership;
- a second read-only query found zero ended memberships with a surviving
  invitation and no active membership.

This proves that the currently running backend follows the intended path for
new leave/removal operations. It does not repair rows left by an older backend,
a manual membership deletion, or another path that bypassed the shared
membership-ending service.

## Confirmed inconsistent state

Both reported UI problems are produced by the same database/cache state:

```text
TeamMember:              missing
TeamMembershipHistory:   present (correct)
TeamInvitation:          ACCEPTED (stale/incorrect)
```

The access denial is correct because authorization uses the current team admin
or an active `TeamMember`; neither Team History nor an accepted invitation
grants access.

## Backend trace

### Normal leave/remove path

[`endTeamMembership`](../backend/src/services/team.service.ts) runs one Prisma
transaction:

1. reads the active membership and team snapshot;
2. records the ended membership;
3. deletes the active `TeamMember` row;
4. deletes every invitation for the same team/invitee pair.

`leaveTeamService` calls it with `LEFT`. `removeTeamMemberService` calls it with
`REMOVED` and the remover ID. Therefore the current normal path does not leave
an `ACCEPTED` invitation behind.

### Why a stale row blocks re-invitation

[`sendTeamInvitationService`](../backend/src/services/team-invitation.service.ts)
first rejects an active member, then looks up the unique
`(teamId, inviteeId)` invitation. A `PENDING` row returns the pending error; any
other surviving row, including `ACCEPTED`, returns the existing-invitation
error. The database unique constraint also prevents a second row.

Therefore merely making the former member visible in the selector is not
enough. The stale accepted invitation must be reconciled or removed before the
send request can succeed.

### Why the old invitation is returned

`getMyTeamInvitationsService` returns every invitation belonging to the user
without checking for a current membership. `getTeamInvitationsService` returns
every invitation for the managed team. Both correctly expose the stored row;
neither currently recognizes an `ACCEPTED` invitation without membership as an
invalid legacy state.

## Frontend trace

### Problem 1: accepted status and invalid Open team link

[`Invitations`](../frontend/src/pages/app/Invitations.tsx) places every
non-`PENDING` invitation in its History section. `InvitationHistoryRow` renders
**Open team** whenever `status === "ACCEPTED"`; it does not verify current team
access.

With a stale accepted row, clicking the link navigates to the team detail page.
The protected API then correctly returns “You are not a member of this team.”
The incorrect part is advertising **Open team**, not the authorization denial.

### Problem 2: former member missing from suggestions

[`Members`](../frontend/src/pages/app/team/Members.tsx) builds
`unavailableUserIds` from:

- the team admin;
- all active members;
- every invitee in the team's invitation list, regardless of status.

[`PlatformUserSelector`](../frontend/src/components/teams/PlatformUserSelector.tsx)
then removes those IDs from the platform-user search result. Consequently the
stale `ACCEPTED` invitation hides the former member and displays “No available
users found.” The platform-user backend search itself does return ordinary
matching users; the exclusion happens in the team UI.

## TanStack Query trace

Relevant keys are:

```text
['teams', 'list']
['teams', 'history']
['teams', 'detail', teamId]
['teams', 'detail', teamId, 'members']
['team-invitations', 'team', teamId]
['team-invitations', 'received']
```

Queries use a global `staleTime` of 30 seconds.

- The successful Leave mutation removes team-detail queries and invalidates
  team list, Team History, and all invitation queries.
- The successful Remove mutation invalidates team detail, members, team list,
  and the managed team's invitation query.
- A `team:membership-changed` socket event invalidates all team, invitation,
  conversation, and task queries in the affected user's connected browser.

The current cache flow is sufficient when the current backend transaction
deletes the invitation. If the database still contains the accepted row, every
refetch faithfully restores the broken UI state. A hard refresh cannot repair
that database inconsistency.

## Socket trace

After a successful leave/removal transaction, the controller:

1. removes affected sockets from the team room;
2. removes them from the team conversation room;
3. emits `team:membership-changed` to the team room and affected user's personal
   room.

[`RealtimeProvider`](../frontend/src/realtime/RealtimeProvider.tsx) responds by
invalidating the affected query families. If the user is disconnected, server
authorization still revokes access immediately, and later queries read the
database state. Sockets can explain a temporary stale display, but not a stale
accepted row that survives reload.

## Root-cause conclusion

The two visible problems share one root cause: an obsolete `ACCEPTED`
`TeamInvitation` survives after its active membership ends. Possible sources
are legacy data created before invitation cleanup, an older deployed backend,
or a membership-deletion path that bypassed `endTeamMembership`.

The current UI has two defensive gaps that amplify that inconsistent row:

1. accepted status alone renders **Open team**;
2. every invitation status excludes a user from the selector.

The later implementation tasks must address both the source-of-truth
invariant and these defensive UI assumptions. Team History must remain intact
and must never be used as authorization.
