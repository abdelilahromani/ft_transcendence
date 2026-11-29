# TeamRoom Makefile and runtime guide

The root [`Makefile`](../Makefile) is a short wrapper around Docker Compose. It starts PostgreSQL, the Express/Socket.IO backend, and Nginx serving the compiled React app.

## Start and URLs

From the repository root, run `make` (the `up` target). It executes `docker compose up -d --build` and prints `https://localhost:8443`. Nginx uses a locally generated self-signed certificate, so a browser may ask you to trust it. `http://localhost:8080` redirects to HTTPS on port 8443.

The containers are:

| Service | Purpose |
|---|---|
| `postgres` | PostgreSQL data in the `postgres_data` volume |
| `backend` | Node, Express, Prisma, and Socket.IO on internal port 3000 |
| `nginx` | HTTPS gateway and static React build; proxies `/api`, `/uploads`, and `/socket.io` |

The frontend Dockerfile builds React with Node and copies the Vite `dist` output into Nginx. The backend container deploys Prisma migrations before starting its server. The backend port is exposed only inside the Compose network; PostgreSQL is mapped to host port 5432.

## Current Makefile targets

| Command | What it runs |
|---|---|
| `make` or `make up` | `docker compose up -d --build` |
| `make start` | `docker compose up -d` using available images |
| `make stop` | Stop containers while keeping them and their volumes |
| `make down` | Remove containers and network while preserving named volumes |
| `make restart` | `down`, then `up -d --build` |
| `make build` | Build all images |
| `make rebuild` | Build all images without cache, then start containers |
| `make logs` | Follow Compose logs; exit with `Ctrl+C` |

The current Makefile has no `SERVICE`, `ps`, `health`, `test`, or `test-e2e` targets. Use Docker Compose directly for a single service, for example `docker compose up -d --no-deps --build nginx` after a frontend change, or replace `nginx` with `backend` after a backend change. The dependent services must already be running when `--no-deps` is used.

To run the backend test script, use `cd backend` and `npm test` with its required environment. The Nginx stack test also requires a running stack and a test-process configuration that trusts the local certificate.

## Vite development versus Docker

`cd frontend && npm run dev` starts the Vite development server, normally on port 5173. [`frontend/vite.config.ts`](../frontend/vite.config.ts) proxies `/api`, `/uploads`, and `/socket.io` to a locally running backend on port 3000, including WebSocket upgrades. This proxy is only for Vite development. The Docker site uses Nginx for those paths and needs a rebuilt frontend image to show source changes.

`docker compose down` preserves PostgreSQL, uploaded avatars, and TLS certificates in named volumes. Removing those volumes requires an explicit `docker compose down --volumes` and deletes that stored data.

For the event and persistence flow, see [Chat and real-time workflows](chat-realtime.md) and [Socket.IO](socketio.md).
