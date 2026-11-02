Executive Summary

- Project: TeamRoom, an ft_transcendence web application combining simplified Trello-style task management with Slack-style team communication.
- User responsibility (Person C): Tasks, Advanced Search, Public API, and Prisma/database coordination. Other teammates own authentication/accounts, teams/permissions/design, and realtime/chat.
- Backend architecture: Express + TypeScript + Prisma + PostgreSQL using a Route → Controller → Service → Prisma → PostgreSQL flow.
- Task backend is substantially complete: CRUD, validation, filtering, searching, sorting, pagination, team access restrictions, and OWNER/MANAGER task-management permissions.
- Public API is substantially complete: API-key authentication, five task endpoints, rate limiting, shared task services, and planned static API documentation.
- API keys: One per user, raw key shown only when created/regenerated, SHA-256 hash stored in PostgreSQL.
- Automated API tester: Moulinette-style tester was built. A cross-team access test initially failed because the test incorrectly used a team where Ayoub was actually a member. It was corrected to use Adam’s isolated Side Project.
- Git integration: feat/public-api was updated with main; merge conflicts were resolved. The intended next integration path was test → push feature branch → merge/PR into main.
- Docker backend: PostgreSQL and backend are containerized. Prisma Client is generated during image build; migrations are applied at container startup with prisma migrate deploy.
- Environment variables: Backend secrets/config stay in backend/.env; Compose loads them through env_file. Real secrets are not baked into the Docker image.
- Docker networking issue: Docker Hub authentication failed over IPv6/rootless-school networking. IPv4 worked. This was identified as an environment/network problem rather than a TeamRoom code issue.
- Frontend production: Vite builds React assets; Nginx serves the production build and proxies /api/ to the backend. A MIME-type issue was fixed by using the standard Nginx MIME mappings/config arrangement.
- Development workflow: Vite runs locally for HMR; backend + PostgreSQL run through Docker. Nginx is not required for normal frontend development.
- Production workflow: Frontend source is built into static assets and baked into the Nginx production image. Frontend source changes require rebuilding that production image, which is considered normal because Docker caching avoids repeating unaffected layers.
- Current state: Production frontend through Nginx works, relative /api/... requests through Nginx work, and the remaining development concern discussed was ensuring direct Vite → backend requests work cleanly through CORS.
  Initial Context and Evolution
  Initial project context
  The work centers on TeamRoom, an ft_transcendence project. The application is intended to provide collaborative team/project-management functionality similar to a simplified combination of:
- Trello-style tasks/project organization.
- Slack-style team communication.
  Responsibilities were divided among four people:
- Person A: accounts, profiles, authentication, OAuth, avatars, friends and related user features.
- Person B: teams, memberships, roles, permissions, administration and design.
- Person C — user: tasks, advanced search, public API and Prisma/database coordination.
- Person D: chat, direct messages, WebSockets, presence and realtime updates.
  The guiding rule throughout the backend work was to avoid implementing teammates’ full responsibilities and instead integrate with their interfaces where necessary.
  Evolution of the conversation
  The discussion progressed roughly through these stages:

1. Task/database design
2. Advanced search and filtering
3. Team-level task authorization
4. Public API design
5. API-key authentication
6. Rate limiting
7. Seed data and API testing
8. Git merge with main
9. Docker networking problems
10. Backend Dockerization
11. Environment-variable handling
12. Makefile simplification
13. Frontend production Docker/Nginx design
14. Development vs production workflows
15. Frontend-to-backend connectivity testing
    Key Themes and Development
16. Backend architecture
    The backend follows:
    Route
    ↓
    Controller
    ↓
    Service
    ↓
    Prisma
    ↓
    PostgreSQL

Responsibilities
Routes

- Define endpoint paths.
- Attach middleware.
- Call controllers.
  Controllers
- Handle request/response concerns.
- Validate inputs.
- Read authentication information.
- Translate service results into HTTP status codes.
  Services
- Contain business logic.
- Perform Prisma queries.
- Enforce task-related data rules and authorization checks.
  This separation was deliberately kept simple rather than introducing additional architectural layers.

2. Backend technical stack
   The backend uses:

- Express
- TypeScript
- Prisma 7
- PostgreSQL
- Zod
- express-rate-limit
- @prisma/adapter-pg
- pg
- tsx / TypeScript tooling
- tsup for production builds
  The Prisma client is generated under:
  backend/src/generated/prisma/

A typical Prisma helper is:
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const adapter = new PrismaPg({
connectionString: process.env.DATABASE_URL!,
});

export const prisma = new PrismaClient({ adapter });

3. Prisma command roles
   Three Prisma operations were distinguished.
   prisma generate
   npx prisma generate

Purpose:

- Reads schema.prisma.
- Generates Prisma Client and TypeScript types.
- Does not require the database to already have migrations applied.
- Does not need a live database connection for normal generation, although the project’s Prisma config requires DATABASE_URL to exist while loading configuration.
  prisma migrate dev
  Used during development when creating/changing migrations.
  prisma migrate deploy
  npx prisma migrate deploy

Purpose:

- Connects to the real database.
- Applies already committed migrations.
- Intended for deployment/runtime environments rather than migration authoring.
  Task System

4. Task schema
   The task model discussed uses UUIDs and includes:
   model Task {
   id String @id @default(uuid()) @db.Uuid
   title String
   description String?
   status TaskStatus @default(TODO)
   deadline DateTime? @db.Timestamptz(6)

teamId String @db.Uuid
assigneeId String? @db.Uuid
createdById String? @db.Uuid

createdAt DateTime @default(now()) @db.Timestamptz(6)
updatedAt DateTime @updatedAt @db.Timestamptz(6)

team Team @relation(fields: [teamId], references: [id], onDelete: Cascade)
assignee User? @relation("TaskAssignee", fields: [assigneeId], references: [id], onDelete: SetNull)
createdBy User? @relation("TaskCreator", fields: [createdById], references: [id], onDelete: SetNull)

@@index([teamId])
@@index([assigneeId])
@@index([createdById])
@@index([status])
@@index([deadline])
}

Task statuses:
enum TaskStatus {
TODO
IN_PROGRESS
DONE
}

5. Task team immutability
   A deliberate decision was made that:
   A task cannot be moved to another team after it is created.

Therefore teamId should not be included in updateTaskSchema.

Allowed update fields:

- title
- description
- status
- deadline
- assigneeId
  Reasoning:
- Avoids complicated cross-team permission behavior.
- Avoids assignee/team consistency edge cases.
- Keeps task ownership/team boundaries simpler.
  Advanced Search

6. Supported task filters
   The task-list query supports:
   status
   teamId
   assigneeId
   deadlineFrom
   deadlineTo
   search
   sort
   order
   page
   limit

page and limit use Zod coercion so URL query strings can become numbers.

Example response shape:
{
"tasks": [],
"pagination": {
"page": 1,
"limit": 20,
"total": 37,
"totalPages": 2
}
}

Search behavior
Text search covers task:

- title
- description
  and uses case-insensitive matching.
  Deadline behavior
  Queries support:
- deadline >= deadlineFrom
- deadline <= deadlineTo
  Pagination
  Prisma performs:
- offset/skip
- limit/take
- total count
  and returns metadata.
  Task Permissions

7. Team-role authorization model
   The agreed task permissions are:
   Action OWNER MANAGER MEMBER
   View/list ✅ ✅ ✅
   Create ✅ ✅ ❌
   Update ✅ ✅ ❌
   Delete ✅ ✅ ❌

Global ADMIN and MODERATOR roles were not automatically treated as task overrides, because the available team-role design did not specify such behavior.

Helper concept:
async function canManageTasks(userId: string, teamId: string) {
const membership = await prisma.teamMember.findUnique({
where: {
teamId_userId: {
teamId,
userId,
},
},
});

return (
membership?.role === "OWNER" ||
membership?.role === "MANAGER"
);
}

8. Hiding inaccessible tasks
   For fetching a task by ID, access was intentionally incorporated into the database query:
   async function getAccessibleTask(id: string, userId: string) {
   return prisma.task.findFirst({
   where: {
   id,
   team: {
   members: {
   some: {
   userId,
   },
   },
   },
   },
   });
   }

If a task:

- does not exist, or
- exists but belongs to a team the user cannot access,
  the API returns:
  404

rather than 403.

Reason:

- avoids revealing whether an inaccessible task exists.

9. Create/update/delete behavior
   Create
   Checks:
1. User is OWNER/MANAGER.
1. Assignee, if specified, belongs to the task team.
1. createdById is set to authenticated user.
   Update
   Checks:
1. Task is accessible.
1. User can manage tasks for the existing task’s team.
1. Any assignee belongs to that same team.
1. Team cannot be changed.
   Delete
   Checks:
1. Task is accessible.
1. User is OWNER/MANAGER.
1. Task is deleted.
   Authentication Normalization
1. Shared auth shape
   All authentication methods were normalized to:
   req.auth = {
   userId: string,
   authType: "session" | "oauth" | "apiKey",
   };

Express type augmentation:
declare global {
namespace Express {
interface Request {
auth?: {
userId: string;
authType: "session" | "oauth" | "apiKey";
};
}
}
}

export {};

This lets controllers use:
const userId = req.auth?.userId;

without caring which authentication mechanism was used.
Public API 11. Public API requirement
The project subject requires a public API with:

- secured API key
- rate limiting
- documentation
- at least five endpoints including GET/POST/PUT/DELETE forms
  The public task API chosen is:
  GET /api/public/tasks
  GET /api/public/tasks/:id
  POST /api/public/tasks
  PUT /api/public/tasks/:id
  DELETE /api/public/tasks/:id

The same task routes/services are reused rather than duplicating CRUD logic.

Conceptually:
app.use("/api/tasks", taskRoutes);

app.use(
"/api/public/tasks",
apiKeyAuth,
publicApiRateLimit,
taskRoutes,
);

API Keys 12. API-key model
The simplified model allows one API key per user:
model ApiKey {
id String @id @default(uuid()) @db.Uuid
keyHash String @unique @map("key_hash")
userId String @unique @map("user_id") @db.Uuid
createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
lastUsedAt DateTime? @map("last_used_at") @db.Timestamptz(6)

user User @relation(fields: [userId], references: [id], onDelete: Cascade)

@@map("api_keys")
}

Generation
const rawKey = `tr_${crypto.randomBytes(32).toString("hex")}`;

const keyHash = crypto
.createHash("sha256")
.update(rawKey)
.digest("hex");

The raw key:

- is returned to the user when generated.
- is not stored directly.
  Only the SHA-256 hash is persisted.
  Lifecycle
  Supported concepts:
- create
- regenerate/replace
- revoke/delete

13. API-key middleware
    The public API accepts:
    Authorization: Bearer <API_KEY>

Concept:
const authHeader = req.headers.authorization;

const [scheme, rawKey] = authHeader.split(" ");

const keyHash = hashApiKey(rawKey);

const apiKey = await prisma.apiKey.findUnique({
where: { keyHash },
});

req.auth = {
userId: apiKey.userId,
authType: "apiKey",
};

Invalid/missing keys produce:
401

Rate Limiting 14. Scope
Rate limiting applies only to the public API, not every internal endpoint.

Configuration used:
export const publicApiRateLimit = rateLimit({
windowMs: 60 \* 1000,
limit: 60,
standardHeaders: "draft-8",
legacyHeaders: false,
message: {
error: "Too many requests, please try again later",
},
});

Meaning:
60 requests / minute / default limiter client identity

Default express-rate-limit identification is IP-based.

Middleware order chosen:
apiKeyAuth
↓
publicApiRateLimit
↓
taskRoutes

Thus invalid API-key requests are rejected before reaching the limiter.

No custom per-API-key limiter was added because the project requirement only asks for rate limiting, not a specific limiting identity.
Public API Documentation 15. Documentation approach
The project requirement does not mandate Swagger/OpenAPI.

The chosen plan was a static frontend documentation page:
/api/docs

Intended contents:

- API authentication
- Bearer key format
- 60/minute rate limit
- all five endpoints
- request bodies
- filters/query parameters
- example responses
- errors/status codes
  Swagger remained an optional alternative rather than a requirement.
  Seed Data

16. Mock users
    The seed contains:
    Ayoub
    11111111-1111-4111-8111-111111111111
    tr_test_ayoub_123456789

Sara
22222222-2222-4222-8222-222222222222
tr_test_sara_123456789

Adam
33333333-3333-4333-8333-333333333333
tr_test_adam_123456789

Teams
TeamRoom Dev
aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa

School Project
bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb

Side Project
cccccccc-cccc-4ccc-8ccc-cccccccccccc

Memberships
TeamRoom Dev

- Ayoub — OWNER
- Sara — MEMBER
- Adam — MEMBER
  School Project
- Sara — OWNER
- Ayoub — MEMBER
  Side Project
- Adam — OWNER
- Ayoub — not a member
- Sara — not listed
  This membership arrangement became important for testing access isolation.
  Public API Test Suite

17. Test style
    A custom test-api.ts was built in a Moulinette-like style:
    [OK] test name
    [KO] test name
    reason

32/33 passed

Tests cover areas such as:

- missing API key
- invalid API key
- invalid authorization scheme
- task listing
- inaccessible team filtering
- unknown task
- status filtering
- team filtering
- assignee filtering
- text search
- deadline filtering
- sorting
- pagination
- invalid query values
- invalid task payload
- task creation permissions
- assignee membership
- reads
- updates
- team immutability
- cross-team isolation
- deletion
- rate limiting
  Rate-limit tests are kept last because they intentionally consume the request quota.

18. Failed cross-team test
    A test originally failed:
    [KO] Non-member cannot read task from another team
    Expected 404, got 200

The backend was initially suspected.

Inspection showed the test did:
Sara creates a School Project task
Ayoub reads it

But according to the seed:
Ayoub is MEMBER of School Project

Therefore 200 was correct.
Corrected scenario
The test was changed to:
Adam creates a Side Project task
↓
Ayoub tries to read it
↓
Ayoub is not a Side Project member
↓
expected 404

The tester therefore needed Adam's API key:
const API_KEYS = {
ayoub: "tr_test_ayoub_123456789",
sara: "tr_test_sara_123456789",
adam: "tr_test_adam_123456789",
};

and uses:
ctx.sideProjectTaskId

instead of a School Project test task.
Git Workflow 19. Feature branch
Public API work was done on:
feat/public-api

The feature branch was updated from main with:
git fetch origin
git merge origin/main

Conflicts appeared in:
backend/prisma/schema.prisma
backend/src/app.ts
backend/src/routes/index.ts

The conflicts were manually resolved.

After conflict resolution, the intended sequence was:
git add .
git commit -m "merge main into feat/public-api"

bun seed
bun run test-api.ts

git push origin feat/public-api

Then either:

- merge through a pull request, or
- locally switch to main and merge the branch.
  Docker Networking Incident

20. Docker Hub authentication failure
    While attempting:
    docker compose up -d

Docker failed to pull:
postgres:16-alpine

with:
failed to fetch anonymous token
TLS handshake timeout

Network testing showed:
curl -4 -I https://auth.docker.io

worked.

But:
curl -6 -I https://auth.docker.io

failed.

Conclusion:

- IPv4 path worked.
- IPv6 path did not.
- Docker was encountering a network/TLS problem reaching Docker Hub authentication.
- This was not a TeamRoom project-code issue.
  A retry loop was discussed:
  while ! docker pull postgres:16-alpine; do
  echo "retrying..."
  sleep 2
  done

Possible practical workaround on restricted school networking:

- different network
- phone hotspot
- retry until registry/auth becomes reachable
  Backend Dockerization

21. Initial backend Dockerfile
    Initial form:
    FROM node:22-alpine

WORKDIR /app

COPY package\*.json ./
RUN npm ci

COPY . .

RUN npx prisma generate
RUN npm run build

EXPOSE 3000

CMD ["npm", "run", "start"]

22. npm ci
    npm ci was explained as the deterministic install command for CI/Docker environments.

Compared with npm install:

- installs exactly from package-lock.json
- removes/recreates dependency installation cleanly
- does not update dependency resolution
- requires a valid lock file
  It was preferred for Docker builds.

23. Backend Compose service
    The initial Compose file contained only PostgreSQL.

A backend service was added so Compose could start:
PostgreSQL

- backend

An important Docker-networking rule was discussed:

Inside the backend container, PostgreSQL is reached by its Compose service hostname:
postgres

not:
localhost

Therefore:
DATABASE_URL=postgresql://teamroom:teamroom_password@postgres:5432/teamroom

is appropriate inside Compose.
Environment Variables 24. Backend .env
The backend already had:
backend/.env

Sensitive environment data should remain there rather than be hardcoded in docker-compose.yml.

Compose can load it using:
backend:
env_file: - ./backend/.env

The .env file remains ignored by Git.

A committed:
.env.example

contains placeholders/example values. 25. Frontend origin setting
Backend configuration includes:
FRONTEND_ORIGIN=http://localhost:5173

This is not secret but is environment-specific configuration.

For development, it is correct because the browser origin is:
http://localhost:5173

even though the backend itself runs inside Docker.

The value should not become:
http://frontend:5173

because Docker service names are internal container hostnames, while CORS checks the browser-visible origin.
Prisma Inside Docker 26. Generate versus migrate timing
A key question was whether generation should happen after migrations.

The answer was no.
Build phase
npm ci
→ copy code
→ prisma generate
→ TypeScript build

Runtime phase
container starts
→ prisma migrate deploy
→ backend starts

generate operates from the Prisma schema and creates client code.

migrate deploy applies SQL migrations to PostgreSQL.

They do not need to occur in database-first order. 27. Why migration is not a Dockerfile RUN
This was rejected:
RUN npx prisma migrate deploy

because Docker image building should not depend on a live database.

Instead migration runs at container startup:
CMD ["sh", "-c", "npx prisma migrate deploy && npm run start"]

This ensures:
container runtime
→ database available
→ migrations
→ backend

28. Prisma config build problem
    During Docker build:
    RUN npx prisma generate

failed because:
DATABASE_URL

was required when loading:
prisma7.config.ts

although generation itself was not trying to use the database.

Compose env_file only applies to container runtime, not the image build stage.

A temporary harmless build-time URL was therefore used:
RUN DATABASE_URL="postgresql://dummy:dummy@localhost:5432/dummy" npx prisma generate

The real secret DATABASE_URL stays in the runtime environment.
Backend .gitignore
The backend ignores:
node_modules
.env
dist/
coverage/
_.log
npm-debug.log_
.DS_Store

/src/generated/prisma
generated

Because:
/src/generated/prisma

is ignored, the generated Prisma client must be recreated during Docker build.

Therefore:
RUN npx prisma generate

should remain.
Makefile 29. Simplified Makefile
A deliberately simple Makefile was chosen:
all:
docker compose up -d

up:
docker compose up -d

down:
docker compose down

build:
docker compose up -d --build

logs:
docker compose logs -f

clean:
docker compose down -v

make by itself executes the first target:
all

therefore:
make

runs:
docker compose up -d

30. Rebuilding one service
    A generic target was suggested:
    rebuild:
    docker compose up -d --build $(service)

Usage:
make rebuild service=nginx

or:
make rebuild service=backend

Equivalent direct command:
docker compose up -d --build nginx

Frontend Development and Production 31. Why Nginx is needed in production
Vite’s:
npm run build

does not run a frontend server.

It creates static files:
dist/
├── index.html
├── assets/_.js
├── assets/_.css
└── ...

A web server is needed to respond to requests for those files.

Nginx was chosen to:

1. Serve Vite build files.
2. Handle React Router fallback.
3. Proxy backend /api/ requests.
4. Proxy Socket.IO/WebSocket traffic.
   Frontend Development Mode
5. Dev architecture
   Normal frontend development does not use the Nginx production image.

Development architecture:
Browser
↓
Vite dev server :5173
↓
Backend :3000
↓
PostgreSQL

Frontend runs locally:
cd frontend
npm run dev

or:
bun dev

Benefits:

- HMR/hot reload
- changes appear immediately
- no image rebuild on every React edit
  Backend and PostgreSQL can remain containerized:
  docker compose up -d postgres backend

33. Why not Dockerize frontend dev
    It was explicitly discussed that if a frontend Dockerfile exists only to run Vite in development, it is optional.

Running Vite directly on the host was considered simpler given:

- Node/Bun is already available.
- Faster feedback loop.
- No need to rebuild images.
- HMR works naturally.
  Dockerizing dev frontend can still help teams standardize Node versions, but it was not considered necessary for this workflow.
  Frontend Production / Nginx

34. Project structure discussion
    The project had:
    ./
    ├── docker-compose.yml
    ├── frontend/
    ├── nginx/
    │ └── nginx.conf
    ├── backend/
    ├── Makefile
    └── README.md

It was initially considered whether Nginx should remain a top-level infrastructure component.

The distinction discussed was:

- If Nginx becomes a broad infrastructure/reverse-proxy layer, a top-level nginx/ directory makes sense.
- If Nginx exists solely to package and serve the frontend build, placing its Dockerfile/config near frontend is also reasonable.
  Later, the teammate’s implementation kept Nginx as its own Compose service with frontend build logic.

35. Teammate's Nginx Dockerfile
    The teammate implemented:

# Stage 1: build React

FROM node:22-alpine AS build

WORKDIR /app

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ .
RUN npm run build

# Stage 2: run Nginx

FROM nginx:1.27-alpine

COPY nginx/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]

Because the Dockerfile copies from:
frontend/
nginx/

its Docker build context must be the project root.

Conceptually:
build:
context: .
dockerfile: nginx/Dockerfile

or whatever exact Dockerfile location the project uses.
Nginx Configuration 36. Final teammate Nginx config
The config contains:
server {
listen 80;
server*name *;

    root /usr/share/nginx/html;
    index index.html;

    location /api/ {
        proxy_pass http://backend:3000;

        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /socket.io/ {
        proxy_pass http://backend:3000;

        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";

        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;

        proxy_read_timeout 60s;
        proxy_send_timeout 60s;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }

}

/api/
Requests such as:
/api/public/tasks

are forwarded internally to:
http://backend:3000

/socket.io/
Supports later realtime Socket.IO/WebSocket connections.
React Router fallback
try_files $uri $uri/ /index.html;

ensures frontend routes such as:
/dashboard
/teams/123
/profile

continue to load correctly when directly refreshed.
Nginx MIME Issue 37. Blank production page
At one point:
http://localhost:8000

returned the correct HTML but React rendered a blank page.

Browser console reported:
Failed to load module script:
Expected a JavaScript-or-Wasm module script
but the server responded with MIME type "text/plain".

The original custom full nginx.conf had replaced defaults without importing MIME mappings.

The fix was to include:
include /etc/nginx/mime.types;

when overriding the complete Nginx config.

The teammate’s later approach instead copies only into:
/etc/nginx/conf.d/default.conf

which preserves the main packaged Nginx configuration and its MIME settings.

After fixing the MIME behavior, the frontend rendered correctly.
Rootless Docker Port Restriction 38. Port 80 could not be published
Docker produced:
cannot expose privileged port 80
currently 1024

because Docker is running rootlessly and the user cannot bind privileged host ports under 1024.

Rather than changing system/kernel settings, the chosen solution was:
ports:

- "8080:80"

Meaning:
host :8080
→ Docker
→ Nginx :80

The browser therefore uses:
http://localhost:8080

At one point localhost:8000 was attempted, but docker compose ps showed:
0.0.0.0:8080->80/tcp

so 8080 was the actual published port.
Production API Routing 39. Same-origin API requests
Initially frontend testing used:
fetch("http://localhost:3000/api/public/tasks")

In production through Nginx, this caused unnecessary CORS complications because the page came from the Nginx origin while the browser contacted backend port 3000 directly.

The production request was changed to:
fetch("/api/public/tasks")

Then:
Browser
http://localhost:8080
↓
/api/public/tasks
↓
Nginx
↓
backend:3000

The production API test then succeeded.

This established the preferred production behavior:
Frontend uses relative /api/... URLs so browser traffic stays on the Nginx origin.

Development CORS 40. Vite direct backend access
In development:
Frontend → http://localhost:5173
Backend → http://localhost:3000

These are different origins because ports are part of an origin.

A direct command-line request worked:
curl http://localhost:3000/api/public/tasks \
 -H "Authorization: Bearer tr_test_ayoub_123456789"

and Compose exposed:
backend:
ports: - "3000:3000"

Therefore the backend was reachable.

Browser errors were attributed to CORS/preflight behavior rather than basic network reachability.

Expected backend CORS configuration:
app.use(
cors({
origin: process.env.FRONTEND_ORIGIN,
credentials: true,
}),
);

with:
FRONTEND_ORIGIN=http://localhost:5173

and CORS middleware registered before the API routes.

Because Authorization is sent, the browser may issue an OPTIONS preflight.

A successful response should contain:
Access-Control-Allow-Origin: http://localhost:5173

The exact final resolution of the development CORS issue was not explicitly confirmed afterward.
Frontend API Test 41. Test component
A simple React test was built around:
const [data, setData] = useState<
{ id: string; title: string }[] | null | undefined

> (undefined);

State meaning:
undefined → not loaded / initial state
null → failed/error state
[] → successful but empty
[...] → successful task list

The API response uses:
tasks

plural, not task.

Therefore:
setData(\_data?.tasks || null);

was the correct assignment.

A simple render pattern was used:
{data === undefined && (

  <p>Click the button to load tasks</p>
)}

{data === null && (

  <p>Failed to load tasks</p>
)}

{data?.map((task) => (

  <div key={task.id}>
    {task.title}
  </div>
))}

Production Image Rebuilds 42. Are frontend image rebuilds normal?
Yes, for production.

Development:
source
→ Vite dev server
→ HMR

Production:
source
→ npm run build
→ dist
→ Nginx image

When frontend source changes, rebuilding the production image is normal because the production image is intended to be immutable/self-contained.

Docker caching minimizes unnecessary work.

Given:
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ .
RUN npm run build

a source-only change generally reuses the cached dependency-install layer and reruns mainly:
COPY frontend/
npm run build
final Nginx stage

Crucial Questions and Answers
Why not let MEMBER users create/update/delete tasks?
Because the agreed team-role model reserves task management for OWNER/MANAGER while all team members may view tasks.
Why return 404 instead of 403 for inaccessible tasks?
To avoid leaking the existence of tasks belonging to teams the requester cannot access.
Should tasks be movable between teams?
No.

teamId was intentionally excluded from the update model to avoid cross-team permissions and assignment edge cases.
Should Public API CRUD be duplicated?
No.

The public API reuses the same task services/routes and adds:
apiKeyAuth
rate limiting

around them.
Does the project require Swagger?
No explicit subject requirement was identified.

Static API documentation was considered sufficient if complete.
Should rate limiting cover the entire backend?
No.

It was scoped to the public API.
Should API keys be stored raw?
No.

The raw key is returned at creation/regeneration time; only its SHA-256 hash is stored.
Why was the cross-team API test returning 200?
Because the test used School Project, where Ayoub was already a member.

The test itself was wrong, not the backend authorization.
Why did Docker Hub fail?
The Docker environment could connect to Docker Hub authentication using IPv4 but not IPv6.

This pointed to an environment/network problem.
Why use npm ci?
To install the exact locked dependencies reproducibly in Docker/CI.
Why not RUN prisma migrate deploy during Docker image build?
Because migrations require a live runtime database, while an image build should remain independent of database availability.
Should prisma generate happen only after migrations?
No.

It reads the Prisma schema and generates client code. Migration deployment updates the database separately.
Why did prisma generate fail during Docker build?
The Prisma config expected DATABASE_URL, while Compose runtime environment files are not automatically available during Docker build.

A harmless temporary build-time URL was provided.
Why use Nginx?
Because the Vite production build produces static files rather than a production server.

Nginx:

- serves those files
- provides SPA fallback
- proxies API requests
- supports WebSocket routing
  Should Nginx be used during normal frontend development?
  No.

Vite is preferable because of HMR and instant feedback.
Why did the Nginx frontend initially show a blank page?
JavaScript assets were served as:
text/plain

instead of JavaScript MIME types.

Correct MIME mapping fixed the issue.
Why did port 80:80 fail?
Rootless Docker could not bind privileged host port 80.

It was changed to a host port above 1024 such as:
8080:80

Why use /api/... instead of http://localhost:3000/api/... in production?
Because Nginx already proxies /api to the backend.

Relative requests stay same-origin and avoid unnecessary CORS.
Is rebuilding the Nginx image after frontend production changes normal?
Yes.

It is expected for immutable production images; development should use Vite instead.
Decisions and Justifications
Backend task design
Decision: Task team cannot change after creation.

Reason: Simplifies authorization and team/assignee consistency.
Permission behavior
Decision: OWNER/MANAGER manage tasks; MEMBER reads only.

Reason: Matches team-role ownership agreed with Person B’s role model.
Inaccessible task response
Decision: Return 404.

Reason: Avoid resource-existence leakage.
API-key storage
Decision: Store hash, not raw key.

Reason: Avoid storing credentials directly.
Public API implementation
Decision: Reuse existing task logic.

Reason: Prevent duplicate CRUD/business logic.
Rate limiting
Decision: Only public API; default IP-based limit.

Reason: Meets the stated project requirement without unnecessary complexity.
Public API docs
Decision: Static docs page is acceptable.

Alternative considered: Swagger/OpenAPI.

Reason: Subject requires documentation, not a specific documentation framework.
Docker migrations
Decision: Run prisma migrate deploy on container startup.

Alternative rejected: Dockerfile RUN prisma migrate deploy.

Reason: Runtime database is available at container startup, not reliably during image construction.
Secrets
Decision: Keep sensitive values in backend/.env.

Reason: Do not commit or bake secrets into images/YAML.
Development frontend
Decision: Run Vite locally.

Alternative: Dockerized Vite dev container.

Reason: Local Vite is simpler and provides HMR without image rebuilds.
Production frontend
Decision: Build React/Vite and serve it through Nginx.

Reason: Vite production output is static content requiring an HTTP server.
Production API routing
Decision: Browser calls relative /api/....

Reason: Nginx acts as the frontend/backend gateway and removes cross-origin browser requests.
Data, Examples and Evidence
Important endpoints
GET /api/public/tasks
GET /api/public/tasks/:id
POST /api/public/tasks
PUT /api/public/tasks/:id
DELETE /api/public/tasks/:id

Test API keys
tr_test_ayoub_123456789
tr_test_sara_123456789
tr_test_adam_123456789

These are mock/test credentials, not production keys.
Team IDs
TeamRoom:
aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa

School:
bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb

Side Project:
cccccccc-cccc-4ccc-8ccc-cccccccccccc

Useful Docker commands
docker compose up -d
docker compose up -d --build
docker compose up -d --build nginx
docker compose logs -f
docker compose logs nginx
docker compose logs backend
docker compose ps
docker compose ps -a

Development startup
docker compose up -d postgres backend

Frontend:
cd frontend
npm run dev

or:
bun dev

Production frontend
Current accessible URL after rootless port mapping:
http://localhost:8080

assuming Compose remains:
ports:

- "8080:80"

Glossary
Prisma Client
Generated TypeScript/JavaScript database client based on schema.prisma.
prisma generate
Generates Prisma Client and associated types from the Prisma schema.
prisma migrate deploy
Applies existing committed migrations to a target database.
Migration
Version-controlled SQL/schema change describing how the database evolves.
Docker image
Immutable packaged filesystem/environment used to create containers.
Docker container
Running instance of a Docker image.
Compose service
A service definition in docker-compose.yml, such as postgres, backend or nginx.
Build context
Filesystem area Docker is allowed to access during an image build.
npm ci
Clean deterministic dependency install using package-lock.json.
Nginx
HTTP server/reverse proxy used to serve frontend build assets and proxy backend/realtime requests.
Reverse proxy
A server that receives browser requests and forwards selected requests to another internal service.
Vite
Frontend build/development server providing fast local development and HMR.
HMR
Hot Module Replacement; frontend changes are injected without rebuilding/restarting the full application.
SPA fallback
Serving index.html for application routes not matching physical files so React Router can resolve them.
CORS
Browser cross-origin access policy. Necessary when Vite on :5173 directly contacts backend on :3000.
Preflight
Browser OPTIONS request used to check whether a cross-origin request with headers/methods is permitted.
Origin
Combination of scheme, host and port, e.g.:
http://localhost:5173

and:
http://localhost:3000

are different origins.
MIME type
HTTP declaration describing file type, e.g. JavaScript should be served with an appropriate JavaScript content type rather than text/plain.
Rootless Docker
Docker setup running without root privileges. It can restrict binding privileged host ports such as port 80.
Bearer token
Authorization header form:
Authorization: Bearer <token>

used for the public API key.
HMAC / hashing
No HMAC design was adopted. API keys are SHA-256 hashed before storage.
Assumptions, Restrictions and Limits

- School/1337 machines may have:
  - no sudo
  - limited session storage
  - rootless Docker
  - restricted/flaky networking
- Docker should therefore avoid solutions requiring system-wide privilege changes where possible.
- The frontend development machine already has a workable Node/Bun environment, making local Vite practical.
- backend/.env is not committed.
- Generated Prisma files are ignored and must be recreated.
- API-key test credentials are intended only for seeded development/testing.
- Task global-role overrides are not implemented because no explicit permission specification requiring them was available.
- Person D owns realtime/socket behavior; task work should integrate with it later rather than replacing it.
- Production deployment details such as TLS/domain names were not finalized.
- Exact final hosting infrastructure beyond local Docker Compose was not provided.
  Risks, Doubts and Pending Tasks
  Risks
- Development CORS: Vite → backend direct requests had browser networking/CORS symptoms. Backend reachability was confirmed with curl, but the final browser-side fix was not explicitly confirmed.
- Docker Hub networking: On the restricted environment, IPv6 access to auth.docker.io failed. Image pulls may remain dependent on IPv4/network availability.
- Backend container startup: docker compose ps at one point showed only Nginx + PostgreSQL, meaning backend may have stopped or not started. Logs must be checked whenever /api proxying fails.
- Rootless ports: Host port 80 cannot be bound without privileged configuration. High host ports such as 8080 must be used in the current environment.
- Production environment variables: Vite build-time variables, if later added, need explicit build-time handling because Vite embeds them during compilation.
- API-key lifecycle controllers: At earlier stages they used temporary/mock authentication until Person A’s real authentication integration is available.
- lastUsedAt: Present in API-key schema but updating it was optional and not finalized.
- WebSocket task events: Future integration with Person D still needs to emit task creation/update/deletion events after DB operations if required.
- Public API documentation page: Planned but not shown as completed.
- Production deployment: HTTPS, final domain, secrets management and production CORS/origin configuration remain unspecified.
  Pending Tasks / To-Do
- Confirm browser development request works from:
  http://localhost:5173

to:
http://localhost:3000

with correct CORS headers.

- Verify backend middleware order:
  CORS
  → JSON parsing
  → routes

- Check backend container status whenever full Compose is started:
  docker compose ps -a
  docker compose logs backend

- Finish/verify static public API documentation at:
  /api/docs

- Replace temporary/hardcoded auth assumptions with Person A’s finalized authentication context where required.
- Consider whether ApiKey.lastUsedAt should be updated on successful API-key requests.
- Later coordinate realtime task events with Person D:
  task:created
  task:updated
  task:deleted

- Ensure final branch is merged/pushed cleanly if not already completed.
- Test the full production flow:
  Browser
  → Nginx
  → /api
  → Backend
  → PostgreSQL

- Test the full Socket.IO path after Person D integrates sockets:
  Browser
  → Nginx /socket.io/
  → Backend

Next Steps and Current Status
Current backend status
Completed/substantially completed:

- Task CRUD
- Task validation
- Advanced search
- Filtering
- Sorting
- Pagination
- Team-task permissions
- Public API routing
- API-key model/service/middleware
- Public API rate limiting
- Seed data
- Automated API tester
- Cross-team test correction
- PostgreSQL Docker service
- Backend Docker image
- Prisma generation during image build
- Prisma migration deployment during container startup
- Environment-file handling
  Current frontend/infrastructure status
  Working:
- Vite local development server
- Production Vite build
- Nginx serving frontend
- SPA route fallback
- /api/ reverse proxy
- /socket.io/ reverse proxy configuration
- Nginx JS/CSS MIME handling
- Rootless Docker using host port 8080
- Production relative /api/... frontend request tested successfully
  Immediate practical workflow
  Development
  Start backend/database:
  docker compose up -d postgres backend

Run frontend locally:
cd frontend
npm run dev

Use:
http://localhost:5173

Production-style test
Build/start Compose:
docker compose up -d --build

or:
make build

Use Nginx at the mapped host port, currently:
http://localhost:8080

Frontend production requests should use:
fetch("/api/...")

rather than directly addressing port 3000.
Rebuild only one image
docker compose up -d --build nginx

or with the Makefile target:
make rebuild service=nginx

Development principle retained
Do not rebuild the Nginx production image for every frontend edit.

Use:
Vite + HMR for development

and rebuild:
Nginx production image

only when validating or preparing the production-style application.
