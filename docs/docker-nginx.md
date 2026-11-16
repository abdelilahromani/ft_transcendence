# Docker and Nginx

## Images, containers, and Compose

An **image** is a packaged filesystem and startup command. A **container** is a running instance of an image. Docker Compose describes several related containers, networks them by service name, and manages volumes.

TeamRoom defines three services in [`docker-compose.yml`](../docker-compose.yml):

| Service | Image/build | Internal role | Host port |
|---|---|---|---|
| `postgres` | `postgres:16-alpine` | Durable relational database | `5432` |
| `backend` | [`backend/Dockerfile`](../backend/Dockerfile) | Node/Express/Socket.IO | `3000` |
| `nginx` | [`frontend/Dockerfile`](../frontend/Dockerfile) | Static React + reverse proxy | `8080` → container `80` |

Compose creates a private network. The backend connects to hostname `postgres`; Nginx connects to hostname `backend`. `localhost` inside a container means that same container, so service DNS names are required.

## Complete topology

```mermaid
flowchart LR
    Browser[Browser localhost:8080] --> N[Nginx container :80]
    N -->|/ static assets| Files[React dist]
    N -->|/api, /uploads, /health| B[Backend container :3000]
    N -->|/socket.io + upgrade| B
    B -->|postgres:5432| P[(PostgreSQL container)]
    B --> AV[(avatar_data volume)]
    P --> PV[(postgres_data volume)]

    Dev[Optional direct host access] -->|localhost:3000| B
    Dev -->|localhost:5432| P
```

Port 5173 belongs to the Vite development server, not the Docker production-like path. Port 8080 is Nginx serving the built frontend and proxying backend traffic from one origin.

## Image builds

### Backend image

The backend Dockerfile:

1. starts from Node 22 Alpine;
2. sets `/app` as working directory;
3. copies package manifests and runs reproducible `npm ci`;
4. copies source;
5. generates Prisma Client using a dummy build-time URL;
6. bundles the backend;
7. exposes port 3000;
8. starts with migrations, seed, then `node dist/server.js`.

Generation needs schema metadata but not a live database, hence the dummy URL. Runtime migrations use the Compose-provided real `DATABASE_URL`.

### Frontend/Nginx image

The frontend Dockerfile is multi-stage:

1. Node installs dependencies and runs the Vite production build.
2. A clean Nginx image copies `dist/` to `/usr/share/nginx/html`.
3. It copies [`nginx/nginx.conf`](../nginx/nginx.conf).

The final image does not need Node to serve the UI, reducing runtime size and surface area.

## Nginx reverse proxy

A reverse proxy accepts the public connection and forwards selected paths to an internal service. It gives the browser one origin for frontend, REST, avatars, and Socket.IO.

### Server and static root

```nginx
listen 80;
root /usr/share/nginx/html;
index index.html;
client_max_body_size 3m;
```

Nginx accepts HTTP in the container, serves the built React files, and rejects requests larger than 3 MiB before they reach Express. Multer's file limit is lower (2 MiB), leaving room for multipart overhead.

### API and avatars

`location /api/` and `location /uploads/` use:

```nginx
proxy_pass http://backend:3000;
proxy_set_header Host $host;
proxy_set_header X-Real-IP $remote_addr;
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
proxy_set_header X-Forwarded-Proto $scheme;
```

`proxy_pass` uses Compose DNS. `Host` preserves the requested host. `X-Real-IP` records the immediate client address seen by Nginx. `X-Forwarded-For` appends the address to a proxy chain. `X-Forwarded-Proto` preserves whether the public request was HTTP/HTTPS.

Express must explicitly trust a known proxy before treating forwarded values as authoritative. The current app has no `trust proxy` configuration.

The uploads block is required because avatar URLs stored in PostgreSQL are `/uploads/avatars/...`. Without it, Nginx's React fallback could return `index.html` instead of the image.

### Socket.IO upgrade

```nginx
location /socket.io/ {
    proxy_pass http://backend:3000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_read_timeout 60s;
    proxy_send_timeout 60s;
}
```

The handshake starts as HTTP. `Upgrade` and `Connection` allow switching to WebSocket. HTTP/1.1 is required for that upgrade behavior. Read/send timeouts allow an idle long-lived connection longer than ordinary short HTTP work. Socket.IO heartbeats also help keep it active.

### Health route

The exact-match `location = /health` proxies to Express's `{ status: "ok" }` endpoint. Exact matching prevents React fallback from returning a successful HTML page that only looks healthy.

This health handler proves that Nginx can reach the Node process and Express can respond. It does not query PostgreSQL, so it is a liveness/basic-routing check, not a complete database readiness check.

### React Router fallback

```nginx
location / {
    try_files $uri $uri/ /index.html;
}
```

A browser refresh at `/app/teams` asks Nginx for that path. There is no physical file, so Nginx returns `index.html`, allowing React Router to interpret the URL. Specific `/api`, `/uploads`, `/socket.io`, and `/health` locations must appear as more specific matches so they do not become frontend HTML.

## Startup with Make

The root [`Makefile`](../Makefile) makes `make` equivalent to `make up`:

1. verify Docker, Compose, curl, `ss`, `.env`, and Compose syntax;
2. detect host port conflicts;
3. run `docker compose up -d --build --remove-orphans`;
4. poll `http://localhost:8080/health` for up to 60 seconds;
5. report the application URL.

Other targets start/stop, show logs/status, run backend tests, and execute the real Nginx stack test. `make reset` deletes database and avatar volumes and is intentionally destructive.

`depends_on` controls startup order but does not guarantee PostgreSQL is ready to accept connections. There is no Compose database healthcheck. The backend immediately runs migrations, so a slow database startup can cause a first-start failure; adding a health condition or retry policy would make startup more robust.

## Volumes and persistence

- `postgres_data` preserves database files across container recreation.
- `avatar_data` preserves `/app/uploads` across backend recreation.

`docker compose down` keeps named volumes. `down --volumes` removes them. Source code is built into images rather than bind-mounted, so changes require rebuilds.

## Environment configuration

Compose reads [`backend/.env`](../backend/.env.example) for backend variables and overrides `DATABASE_URL` with the internal `postgres` hostname. The example documents `DATABASE_URL`, `JWT_SECRET`, and `PORT` without containing real secrets.

Environment variables separate deployment values from source. They are still visible to the process and container operators; production orchestration should use a secret-management mechanism.

## HTTPS status

The current Nginx server listens only on HTTP and has no certificates. For production, either configure TLS in Nginx or place a trusted TLS-terminating proxy/load balancer in front. Secure cookies and encrypted WebSocket traffic depend on HTTPS/WSS at the browser-facing edge.

## Development versus integrated mode

| Mode | Frontend | Backend | Public URL |
|---|---|---|---|
| Vite development | Vite dev server, hot reload | `tsx watch` separately | normally `localhost:5173`, API proxied |
| Docker integrated | Static Vite build in Nginx | Built Node bundle | `localhost:8080` |

The integrated path best exercises Nginx, cookies, upload routing, and WebSocket upgrade. Vite currently proxies only `/api`; Socket.IO and uploads need additional dev handling when the frontend begins using them.

## Infrastructure tests

[`backend/tests/nginx-stack.test.ts`](../backend/tests/nginx-stack.test.ts) is designed to run against the real Compose Nginx endpoint when `NGINX_E2E=1`. It exercises authentication, sockets, presence, conversations, messages/history, reconnection, tasks, outsider isolation, and logout. Its presence in the repository is test coverage evidence; this handbook does not claim it was executed during documentation generation.

## Summary

Compose runs PostgreSQL, the backend, and Nginx on one private network. Nginx serves React and forwards API, upload, health, and Socket.IO traffic from one browser origin. Named volumes retain data, while HTTPS and stronger database readiness handling remain deployment work.
