# Advanced permissions: current implementation audit

Status: **completed read-only audit**. This document records the implementation
that exists before the Admin Access Request work starts. No application
behavior was changed by this audit.

The target behavior is defined in
[the global-role and unified-dashboard contract](./global-role-unified-dashboard-contract.md).

## Executive result

The codebase already has a sound separation between global account roles and
Part B team roles:

- authentication stores a global role on `User`;
- new Email and 42 accounts are now created as `USER`;
- global Admin user read/update/delete endpoints exist;
- reusable middleware loads the current role from the database;
- team authorization is centralized around `Team.adminId` and active
  `TeamMember` rows;
- the frontend already uses one authenticated dashboard for every account.

The Admin Access Request feature does not exist yet. There is no Prisma model,
backend endpoint, frontend API/hook, Profile section, Admin Console, or
role-protected frontend route for it.

## 1. Authentication audit

### Confirmed behavior

- `POST /api/auth/register` validates only `username`, `email`, and `password`.
  The service explicitly writes `GlobalRole.USER`.
- Email login reads the stored user and returns its current `globalRole`; it
  does not accept or update a role.
- New 42 accounts are explicitly stored as `USER`.
- Existing 42 accounts are returned without replacing their stored role.
- The 42 OAuth context contains a signed purpose and state only. It does not
  preserve a client-selected role.
- The session JWT contains only `userId`. This is desirable: protected role
  checks load the current role from the database, so a role change does not
  require issuing a new token.
- `/api/auth/me` returns the current stored role to the frontend.

### Evidence

| Behavior | Source |
|---|---|
| Authentication routes | `backend/src/routes/auth.routes.ts:47-54` |
| Registration validation excludes role | `backend/src/validators/auth.validator.ts:7-11` |
| Registration forces `USER` | `backend/src/services/auth.service.ts:33-64` |
| Login returns stored role | `backend/src/services/auth.service.ts:80-115` |
| Current-user response includes role | `backend/src/services/auth.service.ts:118-133` |
| OAuth signed state schema has no role | `backend/src/validators/auth.validator.ts:2-5` |
| Existing 42 role is preserved | `backend/src/services/oauth.service.ts:83-97` |
| New 42 account is `USER` | `backend/src/services/oauth.service.ts:123-132` |
| JWT verifies identity only | `backend/src/middleware/require-auth.ts:4-45` |

### Gaps and constraints

- There is no Admin Access Request lifecycle.
- There is no rate limiter dedicated to creating Admin requests.
- Registration uses a normal `z.object`, which strips unknown properties;
  the service-level forced `USER` assignment is the important security
  backstop and must remain.
- A role promotion must invalidate or replace the frontend current-user cache,
  even though subsequent backend requests already see the new database role.

## 2. Admin CRUD audit

### Existing endpoints

The router is mounted at `/api/admin` and currently provides:

| Method and path | Current authorization | Behavior |
|---|---|---|
| `GET /api/admin/users` | `SUPER_ADMIN` | List every user |
| `GET /api/admin/users/:userId` | `SUPER_ADMIN` | Read one user |
| `PATCH /api/admin/users/:userId` | `SUPER_ADMIN` | Update username or email |
| `PATCH /api/admin/users/:userId/role` | `SUPER_ADMIN` | Update a global role when safety checks pass |
| `DELETE /api/admin/users/:userId` | `SUPER_ADMIN` | Delete another user when safety checks pass |

The endpoints never return `passwordHash`.

### Existing safety rules

- Mutations run inside Prisma transactions.
- The last `SUPER_ADMIN` cannot be demoted or deleted.
- A System Admin cannot delete their own account through the Admin endpoint.
- An `ADMIN` or `SUPER_ADMIN` controlling one or more teams cannot be demoted
  below team-creation access or deleted until
  those teams are dealt with.
- Unique username/email conflicts are converted into the existing conflict
  error.

### Evidence

| Behavior | Source |
|---|---|
| Admin router and role guards | `backend/src/routes/admin.routes.ts:13-32` |
| Router mounted under `/api/admin` | `backend/src/routes/index.ts:15-26` |
| Update input and allowed roles | `backend/src/validators/admin.validator.ts:5-25` |
| Last-Admin and team-admin demotion checks | `backend/src/services/admin.service.ts:91-153` |
| Self-delete, last-Admin, and team-admin delete checks | `backend/src/services/admin.service.ts:49-89` |
| Safe user list selection | `backend/src/services/admin.service.ts:155-167` |
| HTTP error mapping | `backend/src/controllers/admin.controller.ts:23-109` |

### Gaps and risks

1. There is no Admin endpoint for creating a user; current coverage is read,
   update, and delete rather than complete CRUD.
2. User listing has no search, filtering, pagination, or result metadata.
3. `MODERATOR` still has read access to all users, and Admin updates may assign
   `MODERATOR` or `GUEST`. The new request workflow must handle only
   `USER -> ADMIN`; legacy-role removal requires a separate migration decision.
4. Last-Admin checks count rows inside a transaction but do not request a
   serializable isolation level or use another concurrency guard. Concurrent
   demotions/deletions need explicit protection and tests.
5. The update service does not receive the acting Admin ID. It therefore does
   not distinguish self-demotion from demoting another Admin, except through
   last-Admin and controlled-team rules.
6. User deletion has broad relational effects through Prisma cascades. Its
   final behavior must be explicitly designed and tested before exposing it in
   the frontend.
7. There is no frontend consumer for the Admin user endpoints.

## 3. Permission middleware audit

### Confirmed pipeline

The reusable backend pipeline is:

```text
requireAuth -> loadCurrentUser -> requireGlobalRole(...allowedRoles)
```

- `requireAuth` verifies the HTTP-only session cookie and stores `userId`.
- `loadCurrentUser` fetches the current database record and stores
  `res.locals.globalRole`.
- `requireGlobalRole` returns `403` when the loaded role is not allowed.

This pipeline is already used by Admin routes and Team routes. It is suitable
for the future Admin Access Request review routes. USER-owned request routes
need authentication and current-user loading, but must not require ADMIN.

### Evidence

| Layer | Source |
|---|---|
| Session authentication | `backend/src/middleware/require-auth.ts:4-45` |
| Current database role loading | `backend/src/middleware/load-current-user.ts:4-29` |
| Global-role authorization | `backend/src/middleware/require-global-role.ts:4-17` |
| Admin middleware composition | `backend/src/routes/admin.routes.ts:15-31` |
| Team middleware composition | `backend/src/routes/team.routes.ts:23-46` |

### Constraint

Frontend role checks are presentation logic only. Every new Admin Console and
request-review mutation must use this backend pipeline even if its link or
button is hidden in React.

## 4. Frontend and unified-dashboard audit

### Confirmed behavior

- All authenticated routes share `ProtectedRoute` and `AppLayout`.
- `ProtectedRoute` checks authentication only; it does not currently support
  allowed global roles.
- `useCurrentUser` caches `/api/auth/me` under
  `['auth', 'currentUser']` with retries disabled.
- Email login clears the old QueryClient cache and writes the returned user to
  the current-user key.
- The shared sidebar reads the same current-user query.
- The Create Team link and button are shown only to frontend users whose
  `globalRole` is `ADMIN`.
- No second Admin dashboard exists, which already matches the confirmed
  unified-dashboard contract.

### Evidence

| Behavior | Source |
|---|---|
| Shared authenticated route tree | `frontend/src/App.tsx:25-64` |
| Authentication-only frontend guard | `frontend/src/components/ProtectedRoute.tsx:15-77` |
| Current-user query | `frontend/src/hooks/useCurrentUser.ts:7-15` |
| Current-user query key/type | `frontend/src/utils/authApi.ts:20-30` |
| Login cache replacement | `frontend/src/pages/Login.tsx:24-65` |
| Conditional sidebar Create Team control | `frontend/src/components/layout/AppSidebar.tsx:91-101` |
| Conditional Teams page Create Team control | `frontend/src/pages/app/Teams.tsx:15-30,97-106` |

### Missing frontend pieces

- No Admin Console route or page.
- No Admin-only route guard.
- No Admin Console sidebar entry.
- No Admin user-management API helper, types, hooks, or query keys.
- No Admin Access Request UI in Profile.
- No Admin request review interface.
- No cache synchronization exists for a global-role promotion.

## 5. Part B boundaries that must remain unchanged

Advanced Permissions may add global user administration, but it must not
replace Part B's team authorization model.

### Current authoritative team rules

- A team Admin is the global `ADMIN` or `SUPER_ADMIN` whose ID equals that
  team's `adminId`.
- Another global Admin receives no team power merely because they are an
  Admin. They need an active membership or must be the controlling `adminId`.
- A team `MANAGER` can manage invitations and remove normal `MEMBER` accounts.
- A team `MANAGER` cannot assign roles, edit/delete the team, remove another
  manager, or remove the controlling Admin.
- A `MEMBER` receives access but no management permissions.
- Team creation requires global `ADMIN` or `SUPER_ADMIN` at both route and
  service boundaries.
- Team edit/delete and role assignment require both global Admin routing and
  the contextual controlling-team-Admin check.
- My Teams contains only teams controlled by the current Admin or represented
  by an active membership.
- Team History is read-only and does not grant access.
- Invitation acceptance creates an active `MEMBER` row in a transaction.
- Tasks, chat, conversations, and sockets continue to depend on active team
  access rather than historical membership or the global role alone.

### Evidence

| Boundary | Source |
|---|---|
| Central permission matrix | `backend/src/services/team-permission.service.ts:21-42` |
| Team Admin requires matching `adminId` and global `ADMIN`/`SUPER_ADMIN` | `backend/src/services/team-permission.service.ts:45-77` |
| Manager member-removal restriction | `backend/src/services/team-permission.service.ts:105-156` |
| Team route guards | `backend/src/routes/team.routes.ts:23-46` |
| My Teams active relationship filter | `backend/src/services/team.service.ts:464-523` |
| Service-level team-creation check | `backend/src/services/team.service.ts:525-563` |
| Contextual team details and permissions | `backend/src/services/team.service.ts:397-461` |
| Invitation-management authorization | `backend/src/services/team-invitation.service.ts:73-150` |
| Invitation acceptance transaction | `backend/src/services/team-invitation.service.ts:167-247` |
| Membership History is user-scoped/read-only | `backend/src/services/team-membership-history.service.ts:74-130` |
| Team query-key/cache boundary | `frontend/src/queryKeys/teamQueryKeys.ts:1-16` |
| Existing Part B cache synchronization | `frontend/src/hooks/useTeams.ts:31-195` |

### Files to avoid changing for the Admin request feature

Unless a verified integration requirement appears, the new feature should not
change:

- `backend/src/services/team-permission.service.ts`;
- team invitation, membership history, task, conversation, or socket access
  services;
- team routes and controllers;
- existing team query keys and hooks;
- Part B team pages or permission-aware components.

Part B files may be read and tested for regression coverage. A global-role
promotion should update authentication/Admin caches; it should not fabricate
or invalidate team membership.

## 6. Existing automated evidence

The repository already contains tests for:

- forced USER registration and stored-role login behavior;
- OAuth state validation, new USER creation, and existing-role preservation;
- Admin user read/update/delete permissions and safety rules;
- System-Admin-only team creation;
- the central team Admin/Manager/Member permission matrix;
- invitation permissions and member-removal restrictions;
- role assignment restrictions;
- active-team access and historical-membership isolation.

There are no tests for Admin Access Requests because that model and workflow do
not exist yet.

## 7. Approved implementation boundary for following tasks

The next implementation tasks may add or update these areas:

### Backend

- Prisma enum/model, User relations, and migration for Admin Access Requests;
- dedicated request validator, service, controller, and route;
- Admin request-review routes using the existing global-role middleware;
- Admin service hardening for last-Admin concurrency and final deletion rules;
- focused authentication/Admin/request tests.

### Frontend

- Admin request and Admin user types/API helpers;
- dedicated query keys and TanStack Query hooks;
- a Profile section for the current user's request;
- an Admin Console page inside the existing `AppLayout`;
- an Admin-only frontend route guard and conditional sidebar entry;
- current-user and Admin-request cache synchronization.

### Explicitly preserved

- one shared dashboard and design system;
- Email and 42 accounts starting as `USER`;
- backend authority over permissions;
- the complete Part B team behavior and access model.

## Audit conclusion

The project is ready for the Admin Access Request model without a Part B
refactor. The safest design is additive: reuse the current authentication and
global-role middleware, add a separate request lifecycle, build the Admin
Console inside the existing route/layout tree, and treat the current Part B
permission service as a protected boundary.
