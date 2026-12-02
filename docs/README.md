# TeamRoom backend handbook

This handbook explains the backend of **ft_transcendence / TeamRoom** from the code that is currently in this repository. It connects the theory of Node.js, TypeScript, Express, HTTP, Zod, JWT, Prisma, PostgreSQL, Socket.IO, Docker, and Nginx to the functions that implement the application.

The repository is the evidence for implementation claims. A dependency or database field alone is not treated as a completed feature. The 42 OAuth flow, for example, is documented from its routes, callback, token exchange, and account service; it still requires provider credentials at runtime.

## System at a glance

```mermaid
flowchart LR
    B[Browser] -->|HTTPS and WSS| N[Nginx :8443]
    N -->|static files| F[React build]
    N -->|/api, /uploads, /health| E[Express :3000]
    N -->|/socket.io upgrade| S[Socket.IO on same HTTP server]
    E --> C[Controllers]
    C --> SV[Services]
    SV --> P[Prisma Client]
    P --> DB[(PostgreSQL)]
    C -->|emit after successful write| S
    S -->|rooms and events| B
```

Nginx is the public entry point in the Docker stack. Express handles request/response work. Socket.IO shares Express's Node HTTP server and delivers live events. Prisma translates service operations into PostgreSQL queries.

## Reading order

1. [Backend fundamentals](fundamentals.md) — the client/server model and TeamRoom's complete shape.
2. [Node.js and TypeScript](nodejs-typescript.md) — runtime, event loop, asynchronous work, compilation, and startup.
3. [Express](express.md) — application creation, routers, `req`, `res`, and middleware execution.
4. [HTTP and REST](http-rest.md) — methods, paths, data locations, status codes, and project endpoints.
5. [Middleware, controllers, and services](middleware-controllers-services.md) — the layered request flow.
6. [Validation with Zod](validation-zod.md) — runtime validation and inferred TypeScript types.
7. [Authentication and JWT](authentication-jwt.md) — registration, login, cookies, authorization, logout, and socket authentication.
8. [Prisma and PostgreSQL](prisma-database.md) — models, relationships, queries, transactions, and migrations.
9. [Socket.IO](socketio.md) — handshake, rooms, events, presence, reconnection, and all implemented events.
10. [Chat and real-time workflows](chat-realtime.md) — direct/team chat, persistence, history, presence, and tasks.
11. [Message notifications and unread counts](message-notifications.md) — why chat badges update without a refresh, how read state is stored, and how direct/team counts work.
12. [Security](security.md) — trust boundaries, current controls, and limitations.
13. [Docker and Nginx](docker-nginx.md) — containers, reverse proxying, storage, startup, and networking.
14. [Makefile workflow](makefile.md) — one-command startup, service lifecycle, ports, and operational commands.

For saved event alerts and the notification inbox, see [Notifications](notifications.md).

## Implementation status

| Area | Status in the inspected repository | Main evidence |
|---|---|---|
| Registration, password login, JWT cookie | Implemented | `auth.controller.ts`, `auth.service.ts`, `require-auth.ts` |
| Email verification and password reset | Implemented; email delivery needs provider configuration | `auth.routes.ts`, verification/reset services, email service |
| OAuth 2.0 / 42 login | Implemented; requires provider configuration | `auth.routes.ts`, `oauth.controller.ts`, `oauth.service.ts` |
| Profiles and avatars | Implemented | `user.controller.ts`, upload middleware, `/uploads` proxy |
| Friend requests and friends list | Implemented | friend route/controller/service |
| Teams and permissions | Implemented | team route/controller/service and role middleware |
| Tasks, filtering, search, pagination | Implemented | task validator/controller/service |
| Persistent direct and team chat | Implemented on backend | conversation/message controllers, services, and Prisma models |
| Message-history cursor pagination | Implemented | `listMessagesService()` |
| Latest-message conversation previews | Implemented | `listConversationsService()` returns `lastMessage` for each accessible conversation |
| Direct/team unread message badges | Implemented | `listConversationsService()` returns `unreadCount`; read endpoint saves `lastReadAt` |
| Saved in-app notification inbox | Implemented | Notification model, authenticated inbox routes, recipient Socket.IO event, frontend inbox and sidebar badge |
| Socket authentication and JWT expiry disconnect | Implemented | `server.ts` |
| Rooms, presence, reconnect restoration | Implemented | files under `backend/src/sockets/` |
| Real-time task events | Implemented | `task.controller.ts` |
| Browser chat UI / live client listeners | Implemented | `frontend/src/realtime/RealtimeProvider.tsx`, message hooks, conversation components |
| Signed-in dashboard task and chat previews | Implemented | `frontend/src/pages/app/Dashboard.tsx`; task and conversation queries update after socket events |
| API-key management | Implemented | Authenticated `/api-key` routes and controller; public task API verifies keys |
| HTTPS termination and HTTP redirect | Implemented with a local self-signed certificate | `nginx.conf`, `generate-certificate.sh`, `docker-compose.yml` |

## Source map

The most important entry points are:

- [`backend/src/server.ts`](../backend/src/server.ts): Node HTTP server and Socket.IO lifecycle.
- [`backend/src/app.ts`](../backend/src/app.ts): Express application and global middleware.
- [`backend/src/routes/index.ts`](../backend/src/routes/index.ts): API router composition.
- [`backend/src/utils/prisma.ts`](../backend/src/utils/prisma.ts): shared Prisma Client.
- [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma): relational data model.
- [`docker-compose.yml`](../docker-compose.yml): service topology.
- [`nginx/nginx.conf`](../nginx/nginx.conf): public routing and WebSocket proxying.

Code links in this handbook are relative to `docs/`, so they work in GitHub and common Markdown viewers.
