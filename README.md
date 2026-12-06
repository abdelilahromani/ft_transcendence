*This project has been created as part of the 42 curriculum by mberila, aromani, anachat, ilel-hla.*

# TeamRoom

## Description

TeamRoom is a collaborative workspace for small teams. It brings team membership, task planning, direct and team chat, and activity alerts into one web application. Visitors can read the landing page, privacy policy, and terms. Signed-in users can manage their work and communicate with teammates across connected browsers.

The project follows the revised ft_transcendence subject: the team proposed its own application and selected modules worth at least 14 mandatory points. TeamRoom uses a React frontend, an Express API, PostgreSQL, and Socket.IO. Docker Compose builds and runs the application behind HTTPS.

The main flow is to create or sign in to an account, join a team through an invitation, manage tasks, and discuss the work in a team channel or direct messages. Profiles, friends and online presence, a public task API, role-based administration, and a saved notification inbox support that flow.

## Instructions

### Prerequisites

- Docker Engine with the Docker Compose plugin (the <code>docker compose</code> command).
- GNU Make for the short commands below. Docker Compose can be used directly if Make is unavailable.
- A browser for the local HTTPS site. Nginx generates a self-signed development certificate, which the browser will ask you to accept.
- Node.js 22 and npm only when running services outside Docker. PostgreSQL 16 is included in Compose.

### Configure and run

1. Clone this repository and open its root directory.
2. Create <code>backend/.env</code> and paste the configuration values provided privately by the team. The tracked <code>backend/.env.example</code> lists the required variable names without real credentials; you can copy it as a starting template instead.
3. Check that the privately supplied <code>POSTGRES_PASSWORD</code>, <code>JWT_SECRET</code>, <code>SYSTEM_ADMIN_EMAIL</code>, and <code>SYSTEM_ADMIN_PASSWORD</code> are set. The System Admin password needs at least eight characters. Keep <code>DATABASE_URL</code> consistent with the PostgreSQL settings and Compose hostname <code>postgres</code>. Do not commit the environment file.
4. To enable 42 sign-in, configure <code>FT_CLIENT_ID</code>, <code>FT_CLIENT_SECRET</code>, <code>FT_REDIRECT_URI</code>, and <code>FRONTEND_URL</code>. Register <code>https://localhost:8443/api/auth/42/callback</code> as the 42 application callback. To enable verification and password-reset email, set the Brevo key and sender values. These integrations need working external credentials.
5. Run <code>make</code> or <code>docker compose up -d --build</code>. Open <code>https://localhost:8443</code> and accept the local certificate warning. Port 8080 redirects to HTTPS.
6. Use <code>make logs</code> or <code>docker compose logs -f</code> to inspect startup. The backend applies Prisma migrations and upserts the configured System Admin before starting Express. The normal seed does not delete existing application data.

There are three Compose services: <code>postgres</code> for the database, <code>backend</code> for the API and Socket.IO, and <code>nginx</code> for HTTPS, the reverse proxy, and the built React files. Named volumes preserve database data, uploaded avatars, and the generated certificate. Use <code>make stop</code> to stop containers, <code>make start</code> to reuse built images, and <code>make rebuild</code> to rebuild without cache. <code>docker compose down</code> removes containers but leaves named volumes in place.

### Development and checks

The integrated run path is Docker Compose. For separate local processes, run <code>npm ci</code> in each of <code>backend/</code> and <code>frontend/</code>, configure a reachable PostgreSQL URL, and run <code>npm run dev</code> in both directories. This starts Express and the Vite development server separately.

Backend checks are <code>npm run typecheck</code>, <code>npm run build</code>, and <code>npm test</code>. Frontend checks are <code>npm run lint</code> and <code>npm run build</code>. Docker builds the production bundles. The optional demo seed is separate from the normal System Admin seed and is disabled in production.

From the repository root, run backend tests against a dedicated, unseeded PostgreSQL database. Create an empty database such as `teamroom_test`, and use credentials with permission to create tables in it.

```sh
TEST_DATABASE_URL='postgresql://test_user:test_password@127.0.0.1:5432/teamroom_test' npm --prefix backend test
```

The test command applies migrations, generates the Prisma client, and disables outgoing email in the test process. It rejects the application database and a test database that already contains users. To run a single file, append `-- tests/admin-users.test.ts`. The optional `NGINX_E2E=1` test requires a separate Nginx and backend instance pointing at the same test database.

Before applying the account email migration to existing data, check for conflicting addresses with the query below. If the query returns rows, verify ownership and resolve the duplicates before deploying. The migration preserves all accounts and stops when it finds a conflict. If an attempted deploy already failed on that migration, run `npx prisma migrate resolve --rolled-back 20261206090000_normalize_account_emails --config prisma7.config.ts` from `backend/` after resolving the conflicting data, then deploy again.

```sql
SELECT lower(btrim(email) COLLATE "C") AS normalized_email, count(*)
FROM users
GROUP BY 1
HAVING count(*) > 1;
```

The username index preserves display spelling and enforces uniqueness across case variants. Check existing accounts with `SELECT lower(username), count(*) FROM users GROUP BY 1 HAVING count(*) > 1;` before applying the migration. Resolve collisions with their owners.

Run the browser suite from `frontend/` with `npm ci`, `npx playwright install chromium`, then `npm run test:e2e`.

## Team information

| 42 login | Project role | Primary responsibilities |
| --- | --- | --- |
| mberila ([GitHub](https://github.com/berila7)) | Developer | Authentication, user profiles, avatar upload, friends, 42 OAuth, and account lifecycle. |
| aromani ([GitHub](https://github.com/abdelilahromani)) | Product Owner, developer | Teams, invitations and memberships, permission rules, administration, and shared interface work. |
| anachat ([GitHub](https://github.com/nachat-ayoub)) | Tech Lead, developer | Team tasks, search and pagination, public task API, API keys, and Prisma data work. |
| ilel-hla ([GitHub](https://github.com/iliasgotweirdcodes)) | Project Manager, developer | Direct and team chat, Socket.IO delivery, presence, unread state, and browser compatibility checks. |

The A–D allocation follows the team's project plan. Pull requests also include shared fixes outside each member's primary area.

## Project management

Work was divided among the four members by feature area, with progress tracked through tasks and responsibilities during development. The team held regular meetings to discuss progress, coordinate work, resolve blockers, and plan the next steps. Team discussions and ongoing communication were used to share updates, troubleshoot issues, and integrate features.

GitHub branches, commits, and pull requests tracked code changes and reviews before integration into <code>main</code>. QA findings were shared on Discord. The frontend and backend share API and Socket.IO event contracts, so changes crossing that boundary were checked together.

## Technical stack

| Layer | Technologies | Reason for choosing them |
| --- | --- | --- |
| Frontend | React 19, TypeScript, React Router 7, Vite 8, Tailwind CSS 4, TanStack Query, Lucide | Component-based pages and shared controls, client routing, cached server state, a production static build, and consistent visual styles. |
| Backend | Node.js 22, Express 5, TypeScript, Zod, Socket.IO | HTTP APIs, request validation, and scoped real-time delivery for chat, presence, and other changes. |
| Database | PostgreSQL 16, Prisma 7, PostgreSQL adapter and migrations | Relational constraints connect users, teams, tasks, and conversations; typed queries and migrations keep schema changes explicit. |
| Identity and media | Argon2, JWT in HTTP-only cookies, 42 OAuth, Multer, Sharp, Brevo | Password hashing, cookie sessions, optional remote login, avatar processing, and email flows. |
| Deployment | Docker Compose, multi-stage Dockerfiles, Nginx | A single stack builds the services, serves HTTPS and React assets, and proxies the API and WebSocket traffic. |

In production, Vite compiles the React frontend into static HTML, JavaScript, and CSS; it is not a running server. Nginx serves <code>index.html</code> for client routes, then React Router renders the matching page. Requests under <code>/api</code>, <code>/uploads</code>, and <code>/socket.io</code> are proxied to Express.

## Database schema

The source of truth is [schema.prisma](backend/prisma/schema.prisma), with versioned SQL in [migrations](backend/prisma/migrations/). Most primary and foreign keys are UUIDs. Timestamps such as <code>createdAt</code>, <code>updatedAt</code>, and <code>readAt</code> use PostgreSQL timestamps with time zone.

| Model | Key fields and relationships |
| --- | --- |
| <code>User</code> | Unique username and email, optional password hash and 42 ID, avatar URL, and global role (<code>SUPER_ADMIN</code>, <code>ADMIN</code>, <code>USER</code>). |
| <code>EmailVerificationToken</code>, <code>PasswordResetToken</code> | Hashed token, unique user ID, and expiry; each belongs to one user. |
| <code>AdminAccessRequest</code> | Requester, optional reviewer, status, reason, note, and timestamps. |
| <code>Friendship</code> | Requestor and receiver users, <code>WAITING</code> or <code>ACCEPTED</code> status, and a unique directed pair. |
| <code>Team</code> | Name, description, controlling admin, optional historical creator; has members, invitations, tasks, and at most one team conversation. |
| <code>TeamMember</code> | Composite key of team and user, <code>MANAGER</code> or <code>MEMBER</code> role, and join time. |
| <code>TeamMembershipHistory</code> | Former member, previous role, end reason and time, with a snapshot of team details that survives team deletion. |
| <code>TeamInvitation</code> | Team, inviter, invitee, and invitation status; unique team/invitee pair. |
| <code>Task</code> | Title, description, <code>TODO</code>/<code>IN_PROGRESS</code>/<code>DONE</code> status, optional deadline and assignee, required team, optional creator. |
| <code>ApiKey</code> | One per user, with a key hash and last-used time; the plain key is not stored. |
| <code>Conversation</code> | <code>DIRECT</code> or <code>TEAM</code>; unique sorted-pair key for direct chats or unique team ID for a team channel. |
| <code>ConversationMember</code> | Composite conversation/user key and <code>lastReadAt</code> for unread counts. |
| <code>Message</code> | Content, sender, conversation, and timestamps. |
| <code>Notification</code> | Recipient, optional actor, event type, title, body, optional target path, and optional read time. |

Foreign keys link these records. Deleting a team cascades to its live members, tasks, invitations, and channel. A task assignee is optional, so removing an account can leave the task with its team. Services check authorization before changes; migrations also contain constraints Prisma cannot express directly, such as normalized team-name uniqueness per admin.

## Features list

| Feature | Primary owner(s) | Functionality |
| --- | --- | --- |
| Accounts and authentication | mberila | Register, verify email, sign in or out, reset a password, and use 42 sign-in when configured. |
| Profiles and friends | mberila, ilel-hla | Edit a profile, upload an avatar, view other profiles, manage friend requests and friendships, and see online status. |
| Teams and permissions | aromani | Create, edit, and delete teams; invite people; accept invitations; manage roles and memberships; view membership history. |
| Tasks and discovery | anachat, aromani | Create, view, edit, delete, assign, search, filter, sort, and paginate team tasks, with personal and dashboard views. |
| Chat and presence | ilel-hla | Direct and team conversations, persisted messages, live delivery, friend presence, and unread counts. |
| Saved notifications | ilel-hla, aromani, anachat | Recipient-specific task, team, friendship, account, and role alerts in a paginated inbox with read state. Chat has its own unread badge. |
| Public task API | anachat | Manage an API key and call five documented task endpoints under a per-user request limit. |
| Administration | aromani, mberila | System Admins create, list, inspect, edit, and delete platform users and review Admin access requests; Admins manage their own teams. |
| Public pages and interface | aromani, ilel-hla | Landing page, privacy policy, terms, reusable controls, and a client-side 404 page. |

### Public task API

The Developer page at <code>/app/developer</code> documents the request and response formats. Calls to <code>/api/public/tasks</code> require a bearer API key and have a limit of 60 requests per minute per authenticated key owner. Task access still follows the user's team permissions.

| Method | Route | Action |
| --- | --- | --- |
| GET | <code>/api/public/tasks</code> | Search and list tasks with filters, sorting, and pagination. |
| GET | <code>/api/public/tasks/:id</code> | Read one task. |
| POST | <code>/api/public/tasks</code> | Create a task. |
| PUT | <code>/api/public/tasks/:id</code> | Update a task. |
| DELETE | <code>/api/public/tasks/:id</code> | Delete a task. |

## Modules and points

The revised subject assigns 2 points to a Major module and 1 point to a Minor module. It requires at least 14 mandatory points and caps bonus credit at 5. These are the team's implemented module candidates; final validation belongs to the evaluators.

| Selected module | Type | Points | Owner(s) | Implementation and reason for choosing it |
| --- | --- | ---: | --- | --- |
| Frontend and backend frameworks | Major | 2 | All four | React and Express support the interactive workspace and its HTTP services. |
| Standard user management and authentication | Major | 2 | mberila | Accounts, profiles, default/uploaded avatars, friends, and online state provide stable identities. |
| Organization system | Major | 2 | aromani, anachat | Teams, invitations, memberships, and task ownership organize shared work. Team editing is available in the Overview page and API. |
| Public API | Major | 2 | anachat | Five task endpoints, hashed bearer keys, per-user rate limiting, and the Developer documentation page support external integrations. |
| Advanced search | Minor | 1 | anachat | Task search, filters, sorting, and pagination help find work. |
| ORM | Minor | 1 | anachat, aromani | Prisma models, typed queries, and migrations describe relational data. |
| Real-time features | Major | 2 | ilel-hla | Authenticated Socket.IO rooms deliver chat and other scoped changes; presence handles connections and disconnects. |
| User interaction | Major | 2 | mberila, ilel-hla | Direct chat, profiles, friend requests, friend lists, and removal form the social workflow. |
| Remote authentication with OAuth 2.0 | Minor | 1 | mberila | Optional 42 login connects a campus identity without handling the 42 password. |
| Advanced permissions | Major | 2 | aromani, mberila | Global System Admin/Admin/User and team Manager/Member roles determine UI views and server-enforced actions. System Admins can create a standard account with email verification, inspect its details, edit it, and delete it from the console. |
| Custom design system | Minor | 1 | aromani, ilel-hla | Shared theme tokens, typography, icons, and reused UI components keep pages consistent. |
| Additional browser compatibility | Minor | 1 | All four | The HTTPS application was manually checked in Chrome, Firefox, and Edge. |
| Notification system | Minor | 1 | ilel-hla, aromani, anachat | Saved, recipient-scoped alerts and live unread counts surface important task and account changes. |

The first eight rows total **14 mandatory candidate points**. The other rows total **6 additional candidate points**, but the subject credits at most **5 bonus points**. The selection therefore has a maximum eligible total of **19**, subject to evaluation. The notification module is documented as an extra candidate, not as a twentieth credited point. Its subject requirement covers creation, update, and deletion actions; the saved inbox currently targets the recipient-facing events listed in [notification documentation](docs/notifications.md), so complete action coverage should be checked before claiming that point. TeamRoom does not claim Swagger/OpenAPI: its running API documentation is the Developer page.

### Browser testing and limitations

The team checked Chrome, Firefox and Edge. The local HTTPS stack uses a self-signed certificate. Each browser or browser profile must trust it before testing sessions and live updates. Safari on a physical Apple device has not been verified by the checks documented here.

### Custom design system

TeamRoom uses a shared [Tailwind v4 theme](frontend/src/index.css) with numbered color scales. Primary actions use `bg-brand-500` (`#ff6b35`) with `text-ink-900` and `hover:bg-brand-600`. Use `brand-700` for accent text and focus indicators on light surfaces, `brand-50` for tinted surfaces, and the `ink` scale for neutral backgrounds, borders, and text. The `ocean` and `gold` colors support the TeamRoom identity. Validation and task statuses use Tailwind's red, amber, green, and blue-family scales.

Bricolage Grotesque is the main typeface for interface text. Page headings use a larger, bold scale, and the monospace stack is used for compact metadata such as section labels, table headings, and error codes. The TeamRoom mark uses the brand orange and yellow, and Lucide provides the interface icons. Compact controls such as pagination use 16 px icons. Icon-only actions such as pagination and password visibility have accessible names.

| Reusable component | Where to see it |
| --- | --- |
| `AuthLayout` | Sign in and Register |
| `AuthField` | Sign in and Register |
| `AuthSubmitButton` | Sign in and Reset Password |
| `Divider` | My Tasks and Team Tasks |
| `FilterSelect` | My Tasks and Team Tasks |
| `Pagination` | My Tasks and Team Tasks |
| `TaskTable` | My Tasks and Team Tasks |
| `TaskStatus` | Dashboard and task tables |
| `SidebarLink` | Main navigation and team navigation |
| `NotificationBadge` | Sidebar and conversation list |
| `TeamPageHeader` | Team Overview and Team Members |
| `LegalPage` | Privacy Policy and Terms of Service |

To demonstrate the module, open Sign in and Register, compare My Tasks with Team Tasks, and open the sidebar and chat. Show how the same React components and theme tokens are used on those screens.

## Individual contributions

- **mberila — developer:** implemented authentication, profile and avatar flows, friends, 42 OAuth, and account lifecycle. A key challenge was keeping account operations safe across sessions and related records; hashed credentials, token expiry, and explicit deletion checks address it.
- **aromani — Product Owner and developer:** implemented teams, invitations, membership and role rules, administration, and reusable interface work. A key challenge was separating global account permissions from team permissions; server-side permission helpers and role-aware screens address it.
- **anachat — Tech Lead and developer:** implemented task operations, search and pagination, API-key access, and database queries. A key challenge was exposing tasks to both the application and external clients while preserving access checks; both paths share task behavior behind their authentication middleware.
- **ilel-hla — Project Manager and developer:** implemented direct and team conversations, Socket.IO events, presence, unread state, and notification flows across backend and frontend. A key challenge was keeping multiple sessions and room memberships in sync; scoped rooms, reconnect refetches, and read timestamps address it.

These are primary ownership areas, not exclusive authorship. Repository history includes shared fixes and integration work.

## Resources

- The ft_transcendence subject provided through 42 Intra — project rules, README requirements, and module definitions.
- [React documentation](https://react.dev/learn), [React Router documentation](https://reactrouter.com/start/declarative/installation), and [Vite guide](https://vite.dev/guide/) — components, routing, and frontend builds.
- [Tailwind theme variables](https://tailwindcss.com/docs/theme/) — reusable design tokens.
- [Express routing guide](https://expressjs.com/en/guide/routing.html) and [Socket.IO rooms](https://socket.io/docs/v4/rooms/) — API routes and scoped live events.
- [Prisma Migrate](https://www.prisma.io/docs/orm/prisma-migrate) and [PostgreSQL documentation](https://www.postgresql.org/docs/current/) — schema and database operations.
- [Docker Compose documentation](https://docs.docker.com/compose/) and [Nginx documentation](https://nginx.org/en/docs/) — local stack and reverse proxy.
- Project guides: [backend handbook](docs/README.md), [chat and realtime](docs/chat-realtime.md), [notifications](docs/notifications.md), [HTTP API](docs/http-rest.md), and [Prisma/database](docs/prisma-database.md).

**AI use:** AI was used as a supporting learning, debugging, and documentation tool. For Part B, AI assisted with tracing team membership races, testing System Admin workflows, and reviewing keyboard navigation in the shared dialogs. The team used those findings to update implementation, tests, and documentation. Development decisions, implementation, code integration, and review remained the responsibility of the team members.
