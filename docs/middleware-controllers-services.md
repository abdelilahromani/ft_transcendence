# Middleware, controllers, and services

## Why layers exist

A single route function could parse input, authenticate, query PostgreSQL, emit events, and format errors. It would quickly become hard to test and reuse. TeamRoom separates concerns:

- **Routes** select handlers and define order.
- **Middleware** handles cross-cutting request concerns.
- **Controllers** translate HTTP data and outcomes.
- **Services** implement business rules and persistence orchestration.
- **Prisma** executes typed database operations.

```mermaid
flowchart LR
    R[Route] --> M1[Authentication middleware]
    M1 --> M2[Role/upload middleware when needed]
    M2 --> C[Controller]
    C --> V[Zod validation]
    C --> S[Service]
    S --> A[Authorization query/rule]
    S --> P[Prisma]
    P --> DB[(PostgreSQL)]
    S --> C
    C -->|optional emit| IO[Socket.IO room]
    C --> RESP[HTTP response]
    C -. next(error) .-> EH[Error handler]
```

## Routes

Routes answer “which functions run for this method and path?” [`conversation.routes.ts`](../backend/src/routes/conversation.routes.ts) applies `requireAuth` before every conversation endpoint, then mounts nested message routes.

Routes should remain declarative. They should not contain database queries. TeamRoom generally follows this pattern.

## Middleware and ordering

Middleware can:

1. inspect the request;
2. add trusted state;
3. reject it by sending a response;
4. call `next()`;
5. pass a failure through `next(error)`.

### Global middleware

[`app.ts`](../backend/src/app.ts) registers CORS for the public API, JSON parsing, cookie parsing, static uploads, the API router, and the error handler.

### Authentication middleware

[`requireAuth()`](../backend/src/middleware/require-auth.ts):

1. reads `req.cookies.token`;
2. verifies the JWT signature and expiration;
3. checks that `payload.userId` is a string;
4. sets `req.auth = { userId, authType: "session" }`;
5. also sets legacy/request-local `res.locals.userId`;
6. calls `next()`.

Most current controllers use `req.auth.userId`. `me()` still reads `res.locals.userId`. Both values originate from the same verified payload in this middleware.

[`apiKeyAuth()`](../backend/src/middleware/api-key-auth.middleware.ts) reads `Authorization: Bearer ...`, hashes the raw key, finds it in PostgreSQL, and sets the same `req.auth` shape with `authType: "apiKey"`. That shared shape lets task controllers work with either auth method.

### Role middleware

Team routes run `requireAuth` before [`loadCurrentUser()`](../backend/src/middleware/load-current-user.ts), which looks up the current global role and stores it in `res.locals.globalRole`. [`requireGlobalRole()`](../backend/src/middleware/require-global-role.ts) then checks allowed values.

This order is essential: the role check cannot work before identity and role loading.

### Upload and rate-limit middleware

Multer parses a single `avatar` multipart field into `req.file`, stores it in memory, restricts it to 2 MiB, and checks the declared MIME type. The controller later checks the actual file signature.

The public task API applies a 60-request-per-minute limit after API-key authentication. Only that public route is rate-limited.

[`require-user.ts`](../backend/src/middleware/require-user.ts) trusts an `x-user-id` header after UUID validation, but no current route imports it. It is dormant and must not be treated as production authentication.

## Controllers

Controllers know HTTP concepts: `req`, `res`, status codes, cookies, and Socket.IO stored on the Express app. They should not own complex data rules.

[`createMessage()`](../backend/src/controllers/message.controller.ts) does the following:

1. obtains the authenticated user ID;
2. validates the path UUID;
3. validates the JSON body;
4. calls `createMessageService()`;
5. emits `message:created` using the saved result;
6. returns `201`;
7. maps known errors or forwards unknown failures.

The controller does not write Prisma queries directly. This makes `createMessageService()` reusable and keeps database concerns out of HTTP translation.

## Services

Services accept trusted, validated values and enforce business rules. Examples:

- [`requireConversationAccess()`](../backend/src/services/conversation-access.service.ts) distinguishes direct membership from team membership.
- [`createDirectConversationService()`](../backend/src/services/conversation.service.ts) rejects self-chat, checks the recipient, builds a stable participant key, and handles concurrent duplicate creation.
- [`createTaskService()`](../backend/src/services/task.service.ts) requires the controlling team admin or a MANAGER and verifies that an assignee belongs to the team.
- team services enforce controlling-admin permissions, manager permissions, protected team-admin access, and member-removal rules.

Services can still throw domain-specific errors. Controllers translate those to HTTP semantics.

## Complete message execution trace

```mermaid
sequenceDiagram
    participant Client
    participant Auth as requireAuth
    participant Ctrl as createMessage
    participant Access as requireConversationAccess
    participant Svc as createMessageService
    participant Prisma
    participant DB as PostgreSQL
    participant IO as Socket.IO

    Client->>Auth: POST + token cookie
    Auth->>Auth: verify JWT, set req.auth
    Auth->>Ctrl: next()
    Ctrl->>Ctrl: validate param and body with Zod
    Ctrl->>Svc: conversationId, userId, content
    Svc->>Access: verify membership
    Access->>Prisma: conversation membership query
    Prisma->>DB: SELECT
    DB-->>Access: conversation/access rows
    Svc->>Prisma: transaction: INSERT message + UPDATE conversation
    Prisma->>DB: transaction
    DB-->>Prisma: committed message
    Svc-->>Ctrl: saved message
    Ctrl->>IO: message:created to conversation room
    Ctrl-->>Client: 201 + message
```

If validation fails, no service or database call occurs. If access fails, no insert or event occurs. If the transaction fails, control jumps to the catch block and broadcasting never happens.

## Error propagation

Controllers commonly handle known errors locally because they know the correct status. Unknown errors call `next(error)`. [`errorHandler()`](../backend/src/middleware/error-handler.ts) handles avatar format/size specially and otherwise logs the error and returns a generic 500 message.

Express 5 can also forward rejected async handler promises, but this code consistently wraps controllers in `try/catch`, making the path explicit.

Potential limitations:

- Validation/error response shapes vary (`message`, `error`, `details`, `errors`). A common response contract would simplify clients.
- The global error handler logs raw error objects; production logs should be structured and avoid sensitive values.
- There is no explicit not-found JSON middleware.
- Controllers obtain Socket.IO via string-keyed app settings. It works, but typed dependency injection would expose the dependency more clearly.

## Alternatives

A “fat controller” approach is smaller initially but mixes HTTP and business rules. A repository layer could isolate Prisma from services, useful for a much larger system but extra ceremony here. NestJS would enforce controller/service structure with decorators and dependency injection. TeamRoom's manual Express layering is lighter and visible.

## Summary

Routes define order, middleware establishes trust and shared context, controllers translate protocols, and services protect business invariants and coordinate Prisma. The message flow demonstrates why each layer exists: invalid or unauthorized work stops before persistence, and events follow successful writes.
