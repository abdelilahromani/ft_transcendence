# Team Global Permissions — Completion Tasks

- [x] Task 1 — Secure and review the current `team-global-permissions` worktree.
- [x] Task 2 — Finalize global and team permission behavior.
- [x] Task 3 — Finalize shared API error handling.
- [x] Task 4 — Verify Task error UX manually.
- [x] Task 5 — Run focused automated tests.
- [x] Task 6 — Add team-member avatar previews with a four-avatar limit and `+N` overflow.
- [x] Task 7 — Correct and unify team member counts.
- [x] Task 8 — Apply the final Edit Team behavior.
- [x] Task 9 — Update stale permission documentation.
- [x] Task 10 — Integrate the latest `origin/main` safely.
- [x] Task 11 — Verify Prisma schema and migrations.
- [x] Task 12 — Run final builds, tests, and Docker verification.
- [x] Task 13 — Commit and push the completed work to `team-global-permissions`.

## Final behavior decisions

- Platform roles are `SUPER_ADMIN`, `ADMIN`, and `USER`.
- Only `SUPER_ADMIN` accounts can access the Admin Console and manage platform users.
- `ADMIN` and `SUPER_ADMIN` accounts can create teams and administer teams assigned to them.
- Team-level roles remain `MANAGER` and `MEMBER`.
- The Teams page shows only teams the current user actively administers or belongs to.
- Team rows show the team Admin and active members, with at most four avatars followed by `+N`.
- Team counts include the controlling team Admin.
- The Edit Team button is removed, following the latest explicit UI request.
- API errors support both field-level validation details and action-level `{ "error": "..." }` responses.
