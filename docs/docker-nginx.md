# Docker and Nginx in TeamRoom

This chapter explains the current container and Nginx implementation in TeamRoom. It focuses on how one browser-facing server delivers the React application, forwards API and avatar requests, upgrades Socket.IO connections, and provides local HTTPS.

The repository files are the source of truth:

- [`docker-compose.yml`](../docker-compose.yml) defines the running services, ports, private network, and persistent volumes.
- [`frontend/Dockerfile`](../frontend/Dockerfile) builds React and creates the Nginx image.
- [`backend/Dockerfile`](../backend/Dockerfile) builds and starts Express and Socket.IO.
- [`nginx/nginx.conf`](../nginx/nginx.conf) decides how each browser request is handled.
- [`nginx/generate-certificate.sh`](../nginx/generate-certificate.sh) creates the local TLS certificate.
- [`Makefile`](../Makefile) provides short commands for building and running the stack.

## The complete architecture

```mermaid
flowchart LR
    B[Browser]
    H[Host ports]
    N[Nginx container]
    R[React files<br/>/usr/share/nginx/html]
    E[Express and Socket.IO<br/>backend:3000]
    P[(PostgreSQL<br/>postgres:5432)]
    AV[(avatar_data)]
    TV[(tls_data)]
    PV[(postgres_data)]

    B -->|HTTP localhost:8080| H
    H -->|container port 80| N
    N -->|308 redirect| B
    B -->|HTTPS and WSS localhost:8443| H
    H -->|container port 443| N
    N -->|/, /assets| R
    N -->|/api, /uploads, /health| E
    N -->|/socket.io| E
    E --> P
    E --> AV
    N --> TV
    P --> PV
```

Nginx is the only public application entry point in the integrated Docker setup. The browser does not need to know that React, Express, Socket.IO, and PostgreSQL are separate parts. It uses `https://localhost:8443` for all application traffic.

## Images, containers, and Compose

A **Docker image** is a packaged filesystem and startup definition. A **container** is a running instance of an image. Docker Compose creates the related containers together and places them on a private network.

TeamRoom currently defines three services:

| Service | Purpose | Container port | Host access |
|---|---|---:|---|
| `postgres` | Stores relational data | `5432` | `localhost:5432` |
| `backend` | Runs Express and Socket.IO | `3000` | Private to Compose |
| `nginx` | Serves React, terminates TLS, and proxies backend traffic | `80`, `443` | `localhost:8080`, `localhost:8443` |

Compose gives services DNS names matching their service names. Nginx reaches the backend with `http://backend:3000`, and the backend reaches PostgreSQL through `postgres:5432`. Inside a container, `localhost` means that same container, so it cannot be used to address another service.

The backend uses `expose: 3000` instead of a host `ports` mapping. This makes port 3000 available to Nginx on the Compose network without exposing it directly to the browser. Browser traffic therefore passes through the HTTPS entry point.

## How the frontend becomes files served by Nginx

[`frontend/Dockerfile`](../frontend/Dockerfile) uses two build stages.

### Stage 1: build React

```dockerfile
FROM node:22-alpine AS build
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ .
RUN npm run build
```

This stage installs the exact versions from `package-lock.json` and runs the Vite production build. Vite converts the TypeScript, React components, CSS, and imported assets into browser-ready HTML, JavaScript, and CSS under `/app/dist`.

### Stage 2: serve the result

```dockerfile
FROM nginx:1.27-alpine
RUN apk add --no-cache openssl
COPY nginx/nginx.conf /etc/nginx/conf.d/default.conf
COPY nginx/generate-certificate.sh /docker-entrypoint.d/10-generate-teamroom-cert.sh
COPY --from=build /app/dist /usr/share/nginx/html
```

The final image contains Nginx and the compiled files. It does not need Node.js to serve React. The important copy is:

```text
/app/dist  ->  /usr/share/nginx/html
```

Nginx uses `/usr/share/nginx/html` as its document root. A request such as `/assets/index-abc.js` maps to a real file there. A request for `/` returns `index.html`.

## How Nginx chooses what serves a request

The second `server` block in [`nginx/nginx.conf`](../nginx/nginx.conf) contains several `location` rules. Nginx selects the best matching rule for the request path.

| Browser path | Nginx action | Final handler |
|---|---|---|
| `/` or `/assets/...` | Read a built file | Nginx filesystem serving |
| `/app`, `/teams/123` | Fall back to `index.html` | React Router in the browser |
| `/api/...` | Reverse proxy | Express routes |
| `/uploads/...` | Reverse proxy | Express static upload serving |
| `/socket.io/...` | Proxy and allow protocol upgrade | Socket.IO server |
| `/health` | Reverse proxy exact path | Express health handler |

This separation prevents an API request or avatar request from accidentally receiving the React `index.html` page.

## HTTP-to-HTTPS redirect

The first server block accepts unencrypted HTTP inside the Nginx container:

```nginx
server {
    listen 80;
    server_name _;
    return 308 https://$host:8443$request_uri;
}
```

- `listen 80` accepts traffic mapped from host port 8080.
- `server_name _` acts as a catch-all for local host names.
- `return 308` sends a permanent redirect response.
- `$host` keeps the requested host, normally `localhost`.
- `$request_uri` keeps the path and query string.
- `:8443` selects the host port mapped to Nginx's TLS port.

For example:

```text
http://localhost:8080/api/auth/me
        |
        | 308 Location header
        v
https://localhost:8443/api/auth/me
```

Status `308` is useful because clients should preserve the original HTTP method and request body when following it. This matters more for `POST`, `PATCH`, and `DELETE` requests than for an ordinary page load.

## The HTTPS server

```nginx
listen 443 ssl;
ssl_certificate /etc/nginx/tls/teamroom.crt;
ssl_certificate_key /etc/nginx/tls/teamroom.key;
ssl_protocols TLSv1.2 TLSv1.3;
```

Nginx listens on container port 443, which Compose publishes as host port 8443. It uses the certificate and private key from the `tls_data` volume. Only TLS 1.2 and 1.3 are enabled.

Nginx performs **TLS termination**: the encrypted browser connection ends at Nginx. Nginx then communicates with the backend over the private Compose network. The project therefore has HTTPS/WSS at its public edge while keeping the internal architecture simple.

```nginx
client_max_body_size 3m;
```

This limits the complete incoming request to 3 MiB. Avatar upload middleware applies its own lower file limit, while the Nginx allowance leaves space for multipart form metadata. A request above the Nginx limit is rejected before Express handles it.

## Serving React and supporting React Router

```nginx
root /usr/share/nginx/html;
index index.html;

location / {
    try_files $uri $uri/ /index.html;
}
```

`root` tells Nginx where the built frontend lives. `index index.html` selects the default file for `/`.

`try_files` checks three possibilities in order:

1. `$uri`: a file matching the request, such as `/assets/app.js`.
2. `$uri/`: a matching directory.
3. `/index.html`: the single-page application fallback.

The fallback is necessary for client-side routing. If a user refreshes `/app/messages`, no physical `app/messages` file exists. Nginx returns `index.html`, React starts, and React Router interprets `/app/messages` in the browser.

## Proxying the Express API

```nginx
location /api/ {
    proxy_pass http://backend:3000;

    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

`proxy_pass` forwards the request to Express through Compose DNS. Because no trailing slash is added to `proxy_pass`, the complete path is preserved. `/api/teams` reaches Express as `/api/teams`.

The forwarded headers preserve information that would otherwise appear to come only from Nginx:

- `Host $host` preserves the host requested by the browser.
- `X-Real-IP $remote_addr` records the client address seen by Nginx.
- `X-Forwarded-For $proxy_add_x_forwarded_for` appends that address to the proxy chain.
- `X-Forwarded-Proto $scheme` reports that the public request used HTTPS.

Forwarded headers should only be trusted when they come from a known proxy. They do not replace authentication or authorization; JWT verification and permission checks still happen in the backend.

```mermaid
sequenceDiagram
    participant Browser
    participant Nginx
    participant Express
    participant Prisma
    participant PostgreSQL

    Browser->>Nginx: HTTPS GET /api/teams + cookie
    Nginx->>Express: HTTP GET /api/teams + forwarded headers
    Express->>Express: middleware, route, controller, service
    Express->>Prisma: query permitted teams
    Prisma->>PostgreSQL: SQL query
    PostgreSQL-->>Prisma: rows
    Prisma-->>Express: typed records
    Express-->>Nginx: JSON response
    Nginx-->>Browser: encrypted HTTPS response
```

## Serving uploaded avatars

Avatar URLs are stored in the form `/uploads/avatars/<generated-name>.webp`. These are runtime files in the backend's `avatar_data` volume, not part of the Vite build.

```nginx
location /uploads/ {
    proxy_pass http://backend:3000;
    # forwarded headers...
}
```

This rule sends avatar requests to Express, which serves the upload directory. Without it, the general React fallback could return `index.html` for an avatar URL. The browser would receive HTML instead of image data.

The `avatar_data:/app/uploads` volume keeps uploaded files when the backend container is recreated.

## Proxying Socket.IO and WebSocket traffic

Socket.IO begins with an HTTP handshake and can upgrade the connection to WebSocket. The `/socket.io/` block supports both stages:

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

- `proxy_http_version 1.1` enables the HTTP upgrade mechanism.
- `Upgrade $http_upgrade` forwards the browser's requested upgraded protocol.
- `Connection "upgrade"` tells the upstream server that the connection may change protocols.
- the timeouts allow a long-lived connection instead of treating it like a short API request.

With HTTPS at the browser edge, WebSocket traffic uses **WSS**. The flow is:

```mermaid
sequenceDiagram
    participant Client as Socket.IO client
    participant Nginx
    participant Server as Socket.IO server

    Client->>Nginx: HTTPS /socket.io handshake + auth cookie
    Nginx->>Server: HTTP handshake
    Server-->>Nginx: session and supported upgrades
    Nginx-->>Client: encrypted response
    Client->>Nginx: WSS upgrade request
    Nginx->>Server: WebSocket upgrade headers
    Server-->>Client: persistent Socket.IO connection through Nginx
```

Nginx transports the connection. The backend still authenticates the socket, checks room access, tracks presence, and emits events.

## The health location

```nginx
location = /health {
    proxy_pass http://backend:3000;
}
```

The `=` makes this an exact match. `/health` reaches the backend health route, while `/health/anything` does not automatically use this rule.

This endpoint proves that:

1. the browser or test client can reach Nginx over HTTPS;
2. Nginx can resolve and contact `backend:3000`;
3. Express is running and can answer.

It is a basic liveness and routing signal. It does not query PostgreSQL, so it does not prove that every dependency or application feature is ready. The application can run without an external health monitor, but the exact location is useful for testing the proxy path and container state.

## How the local certificate is generated

The Nginx image installs OpenSSL and copies [`nginx/generate-certificate.sh`](../nginx/generate-certificate.sh) into `/docker-entrypoint.d/` inside the image. The official Nginx entrypoint runs executable scripts in that container directory before starting Nginx.

The repository script remains in the `nginx/` folder. Its destination under `/docker-entrypoint.d/` exists only inside the built image.

The script:

1. creates `/etc/nginx/tls` if necessary;
2. checks whether both certificate files already exist and are non-empty;
3. creates a 2048-bit RSA private key and a self-signed SHA-256 certificate;
4. gives the certificate a one-year lifetime;
5. includes `localhost` and `127.0.0.1` as Subject Alternative Names;
6. restricts the private key to mode `600` and makes the public certificate mode `644`.

The certificate is self-signed, so it encrypts traffic but is not trusted automatically by browsers. Seeing **Not secure** or a certificate warning during local development is expected until the certificate is manually trusted. A public deployment needs a certificate signed by a trusted certificate authority for its real domain.

The container can write these files without host `sudo`: the process has permissions inside its own container filesystem and volume. This does not grant root privileges on the 42 host machine.

## Certificate persistence

Compose mounts:

```yaml
tls_data:/etc/nginx/tls
```

The first container start generates the key and certificate. Later container recreations reuse the same named volume, so the script finds the files and does not replace them.

- `docker compose down` keeps the certificate volume.
- `docker compose down --volumes` deletes it along with the database and avatar volumes.
- after deletion, the next start generates a new self-signed certificate.

The script only checks whether the files exist. It does not renew an expired certificate automatically. If the one-year local certificate expires, recreate only the TLS volume or replace it with an appropriate certificate.

## Secure authentication cookies and OAuth URLs

Compose sets `NODE_ENV=production` for the backend. The authentication controllers use that value when configuring the session cookie, so the cookie receives the `Secure` attribute in the integrated HTTPS stack. A secure cookie is sent over HTTPS and not over plain HTTP.

Compose also sets the frontend and 42 OAuth callback URLs to `https://localhost:8443`. This keeps redirects on the same browser-facing origin. Environment variable names can be documented, but secret values such as the JWT signing secret must never be committed or copied into documentation.

## Persistent data volumes

| Volume | Mounted at | Data preserved |
|---|---|---|
| `postgres_data` | PostgreSQL data directory | users, teams, tasks, conversations, messages, and other database rows |
| `avatar_data` | `/app/uploads` in backend | uploaded avatar files |
| `tls_data` | `/etc/nginx/tls` in Nginx | local certificate and private key |

Named volumes survive ordinary container replacement. They are independent from the image, which means rebuilding application code does not erase application data.

## Backend startup in the container

The backend image starts with:

```text
npx prisma migrate deploy && npm run start
```

Migrations must succeed before the compiled server starts. The startup command does not seed the database automatically. This avoids deleting or replacing user-created data every time a container restarts; seeding is an explicit development action.

Compose `depends_on` controls container start order, but it is not a full database-readiness guarantee. If PostgreSQL is unusually slow on a first start, the migration command can fail and the backend may need to be started again.

## Running the stack with Make

The root [`Makefile`](../Makefile) is intentionally small:

| Command | Action |
|---|---|
| `make` or `make up` | Build images and start all services |
| `make start` | Start from existing images |
| `make stop` | Stop containers without removing them |
| `make down` | Stop and remove containers; named volumes remain |
| `make restart` | Recreate and rebuild the stack |
| `make build` | Build images only |
| `make rebuild` | Build without cache, then start |
| `make logs` | Follow logs from all services |

After startup, use:

```text
https://localhost:8443
```

`http://localhost:8080` exists only as the redirect entry point. Port 5173 belongs to the Vite development server and is not used by the integrated Nginx container.

## What was verified for this implementation

The HTTPS infrastructure was checked through the actual Docker stack:

- the frontend and backend images built successfully;
- `nginx -t` accepted the configuration;
- the entrypoint generated the certificate on an empty TLS volume;
- the certificate contains `localhost` and `127.0.0.1` identities;
- TLS 1.2 and TLS 1.3 connections succeeded;
- HTTP on port 8080 returned a `308` redirect to HTTPS;
- HTTPS on port 8443 served the React application;
- `/health` returned the backend health response through Nginx;
- an unauthenticated API request reached Express and returned its expected authentication error;
- the Socket.IO polling handshake reached the backend and advertised WebSocket upgrade support;
- backend port 3000 remained private to the Compose network.

These checks validate infrastructure routing. Individual application features still need their own HTTP, Socket.IO, and browser tests.

## Current limitations and deployment considerations

- The generated certificate is self-signed and intended for local evaluation. Browsers do not trust it automatically.
- Its identities cover only `localhost` and `127.0.0.1`; another host name or IP address will cause a name mismatch.
- Certificate renewal is manual after its one-year lifetime.
- TLS ends at Nginx. Traffic between Nginx and the backend uses HTTP on the isolated Compose network.
- PostgreSQL is still published on host port 5432 for local development. A production deployment would normally keep it private.
- `depends_on` does not wait for database readiness; a health condition or retry strategy would make first startup more resilient.

## Summary

Nginx gives TeamRoom one HTTPS origin. It serves the compiled React files itself, falls back to `index.html` for React Router, forwards REST and avatar traffic to Express, and carries Socket.IO connections to the same backend. Docker Compose supplies private service discovery and persistent volumes. The entrypoint creates a reusable local certificate without requiring host root permissions, while the Makefile keeps the build and startup commands short.
