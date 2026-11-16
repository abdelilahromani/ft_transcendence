# TeamRoom Makefile and Runtime Guide

This guide explains how the root `Makefile` starts TeamRoom, how Docker packages the frontend and backend, and why the project uses ports `5173`, `3000`, `5432`, and `8080`.

For Socket.IO events, rooms, presence, and real-time flows, see [`socketio.md`](socketio.md).

## 1. The one-command goal

From the repository root, run:

```bash
make
```

`make` and `make up` perform the same complete workflow:

1. Check required commands and `backend/.env`.
2. Validate `docker-compose.yml`.
3. Detect conflicts on ports `5432`, `3000`, and `8080`.
4. Build the backend image.
5. Build React and place its `dist` files in the Nginx image.
6. Start PostgreSQL, Express/Socket.IO, and Nginx.
7. Wait until `http://localhost:8080/health` succeeds.
8. Print the application URL.

The result is available at:

```text
http://localhost:8080
```

## 2. Four logical layers, three runtime containers

TeamRoom has four logical parts:

1. PostgreSQL database.
2. Express/Socket.IO backend.
3. React frontend.
4. Nginx gateway and static web server.

It uses three running containers:

| Container | What it runs |
|---|---|
| `teamroom-postgres` | PostgreSQL |
| `teamroom-backend` | Node.js, Express, Prisma, Socket.IO |
| `teamroom-nginx` | Nginx plus the compiled React frontend |

There is no separate frontend runtime container because [`frontend/Dockerfile`](../frontend/Dockerfile) uses a multi-stage build:

```mermaid
flowchart LR
    Source[React and TypeScript source] --> Node[Temporary Node build stage]
    Node -->|npm run build| Dist[Vite dist files]
    Dist --> Nginx[Final Nginx image]
    Node -.-> End[Build stage discarded]
```

The Node stage compiles the frontend. The final image contains Nginx and the generated static files only.

## 3. Complete request architecture

```mermaid
flowchart LR
    Browser[Browser localhost:8080] --> Nginx[Nginx container port 80]
    Nginx -->|/| Frontend[React dist files]
    Nginx -->|/api| Backend[Express backend:3000]
    Nginx -->|/socket.io| Socket[Socket.IO backend:3000]
    Nginx -->|/uploads| Uploads[Avatar volume]
    Nginx -->|/health| Health[Express health route]
    Backend --> Prisma[Prisma]
    Prisma --> Postgres[PostgreSQL postgres:5432]
```

The browser uses one public origin. Docker service names such as `backend` and `postgres` are internal DNS names on the Compose network.

## 4. Ports explained

| Port | Owner | When it is used |
|---|---|---|
| `5173` | Vite | Optional frontend development mode |
| `3000` | Express and Socket.IO | Backend HTTP server |
| `5432` | PostgreSQL | Database connection |
| `8080` | Docker host mapping for Nginx | Complete integrated application |
| `80` | Nginx inside its container | Internal Nginx listening port |

### Why `5173` and `8080` are both correct

`5173` is used by:

```bash
cd frontend
npm run dev
```

Vite reads frontend source files, transforms them during development, and provides hot module replacement.

`8080` is used by:

```bash
make
```

The frontend has already been compiled. Nginx serves the production files and proxies backend traffic.

```text
localhost:5173 = frontend development server
localhost:8080 = complete Docker/Nginx application
```

The Makefile did not change Vite's port. It made the integrated Nginx entry point the default for the full project.

## 5. Docker port mapping

The Nginx service contains:

```yaml
ports:
  - "8080:80"
```

The format is:

```text
HOST_PORT:CONTAINER_PORT
```

Therefore:

```text
Browser connects to host port 8080
Docker forwards it to Nginx container port 80
```

The backend similarly maps `3000:3000`, and PostgreSQL maps `5432:5432`.

## 6. What `make up` checks

The `check` target verifies:

- Docker exists.
- Docker Compose exists.
- `curl` exists for the health request.
- `ss` exists for port checks.
- `backend/.env` exists.
- Docker Compose configuration is valid.
- Required ports are not owned by an unrelated process.

Then `up` runs:

```text
docker compose up -d --build --remove-orphans
```

Options:

| Option | Meaning |
|---|---|
| `up` | Create/start declared services |
| `-d` | Run in the background |
| `--build` | Rebuild images when source changed |
| `--remove-orphans` | Remove old Compose services no longer declared |

## 7. Readiness and `/health`

Starting a container does not guarantee that its application is ready. The backend may still be applying Prisma migrations or starting Node.js.

The Makefile polls:

```text
http://localhost:8080/health
```

for up to 60 seconds.

This path proves:

- Nginx is running.
- Port `8080` is reachable.
- Nginx can resolve and contact the backend container.
- Express is accepting requests.

It is a liveness check, not a complete database or feature diagnostic. `make test-e2e` performs the deeper verification.

## 8. Port mismatch and collision errors

Only one process can normally listen on a host port at a time.

The common conflict is:

```text
Local npm run dev backend → owns port 3000
Docker backend            → also requests port 3000
```

Docker then reports:

```text
bind: address already in use
```

The Makefile now detects this before building and reports which port is occupied outside the Compose stack.

Inspect a port with:

```bash
ss -ltnp '( sport = :3000 )'
```

If it belongs to an old `npm run dev`, stop that terminal with `Ctrl+C`. Then run:

```bash
make
```

Do not run a local backend and Docker backend simultaneously unless one of them uses a different host port.

## 9. Make targets

Show the command list:

```bash
make help
```

### Start and stop

| Command | Behavior |
|---|---|
| `make` or `make up` | Build, start, wait for health |
| `make start` | Start existing images without rebuilding |
| `make stop` | Stop containers but keep them |
| `make down` | Stop/remove containers and preserve volumes |
| `make restart` | Run `down`, then rebuild/start/wait |

### Build

| Command | Behavior |
|---|---|
| `make build` | Build every image |
| `make build SERVICE=backend` | Build only backend |
| `make rebuild` | Build all images without Docker cache |
| `make rebuild SERVICE=nginx` | Rebuild frontend/Nginx without cache |

After frontend changes, this is sufficient:

```bash
make up
```

For a forced frontend rebuild:

```bash
make rebuild SERVICE=nginx
```

### Observe

| Command | Behavior |
|---|---|
| `make ps` | Show service/container status |
| `make logs` | Follow all logs |
| `make logs SERVICE=backend` | Follow backend logs |
| `make logs SERVICE=nginx` | Follow Nginx logs |
| `make health` | Request the public health endpoint |

Exit log following with `Ctrl+C`; containers keep running.

### Test

| Command | Behavior |
|---|---|
| `make test` | Run backend tests inside the backend container |
| `make test-e2e` | Run the real Nginx/REST/Socket.IO integration test |

### Data-safe cleanup

| Command | Database and avatars |
|---|---|
| `make clean` | Preserved |
| `make down` | Preserved |
| `make reset` | Deleted |

`make reset` runs Compose with `--volumes`. Use it only when a fresh database and empty avatar store are intentional.

## 10. Persistent data

Docker Compose defines:

- `postgres_data` for PostgreSQL.
- `avatar_data` for uploaded avatars.

On the current 42 setup, Docker's data root is under `/goinfre`, so large persistent Docker data does not fill the small session filesystem.

Normal commands such as `make down` preserve these volumes. Recreating containers does not delete registered users or avatars.

## 11. Development mode with Vite

Use Vite when actively developing React and you need hot reload:

```bash
docker compose up -d postgres backend
cd frontend
npm run dev
```

Open:

```text
http://localhost:5173
```

The current Vite configuration proxies only `/api` to `http://localhost:3000`.

Before the frontend real-time client is completed, development mode must also account for `/socket.io` and `/uploads`, either with additional Vite proxy entries or an explicit backend Socket.IO URL. The integrated Nginx mode already proxies all three correctly.

For evaluation and complete-system testing, prefer:

```bash
make
```

and open `http://localhost:8080`.

## 12. Responsibilities of each technology

### Make

Provides memorable project commands. It does not run the web application itself; recipes call Docker Compose, `curl`, and tests.

### Docker Compose

Defines services, networks, environment, ports, startup dependencies, and persistent volumes.

### Vite

Transforms and bundles React/TypeScript. It serves source in development on `5173` and creates `dist` during the Docker build.

### Nginx

Serves compiled frontend files and routes `/api`, `/socket.io`, `/uploads`, and `/health` to the backend.

### Express

Handles REST routes, middleware, authentication, controllers, validation, and HTTP responses on port `3000`.

### Socket.IO

Shares the backend HTTP server and provides authenticated real-time rooms and events.

### Prisma

Provides typed database access and applies migrations when the backend container starts.

### PostgreSQL

Stores persistent users, friendships, teams, tasks, conversations, and messages on port `5432`.

## 13. Troubleshooting

### `backend/.env is required`

Create the local environment file with valid `DATABASE_URL` and `JWT_SECRET`. Never commit real secrets.

### `port ... is already used`

Stop the old local server or container using that port. Use `ss -ltnp` to identify it.

### `no space left on device`

Check both filesystems:

```bash
df -h "$HOME" "/goinfre/$USER"
```

Project dependencies and Docker data should remain on `/goinfre`. Browser/editor caches can still fill the session home directory.

### Backend does not become ready

Inspect:

```bash
make ps
make logs SERVICE=backend
make logs SERVICE=postgres
```

Common causes are invalid environment variables, database startup problems, or migration failures.

### Frontend change is not visible on `8080`

Rebuild the Nginx image:

```bash
make rebuild SERVICE=nginx
```

## 14. Recommended 42 evaluation workflow

```bash
make
make ps
make health
make test
make test-e2e
```

Then demonstrate the application through:

```text
http://localhost:8080
```

The key explanation is:

> `make` is the project entry point. Docker Compose starts PostgreSQL, the Node/Express/Socket.IO backend, and Nginx. React is compiled by a temporary Node build stage and served by Nginx, so four logical layers require only three runtime containers. Nginx exposes one browser origin on port 8080 and proxies API, WebSocket, upload, and health traffic to the backend.
