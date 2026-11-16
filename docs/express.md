# Express

## What Express is

Node's `http` module can receive requests, but it exposes low-level streams and leaves path matching, body parsing, middleware composition, and response helpers to the application. Express adds those conveniences while still running on Node's HTTP server.

TeamRoom creates the Express application in [`backend/src/app.ts`](../backend/src/app.ts):

```ts
const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/api", router);
app.use(errorHandler);
export default app;
```

[`server.ts`](../backend/src/server.ts) then wraps it:

```ts
const httpServer = createServer(app);
const io = new Server(httpServer);
httpServer.listen(port);
```

This separation lets the same HTTP server handle ordinary Express requests and Socket.IO's handshake/transport traffic.

## Application initialization order

The actual global order in `app.ts` is:

1. CORS middleware for `/api/public` only.
2. `express.json()` to parse JSON bodies.
3. `cookieParser()` to populate `req.cookies`.
4. Static serving under `/uploads`.
5. The complete API router under `/api`.
6. `/health` and `/` handlers.
7. The final error handler.

```mermaid
flowchart TD
    A[Incoming HTTP request] --> B{Path starts /api/public?}
    B -->|yes| C[Public CORS headers]
    B -->|no| D[Continue]
    C --> D[JSON body parser]
    D --> E[Cookie parser]
    E --> F{/uploads match?}
    F -->|yes| G[Static file response]
    F -->|no| H{/api match?}
    H -->|yes| I[API router]
    H -->|no| J[/health or / handler]
    I --> K[Error handler if next(error)]
    J --> K
```

Order matters. `requireAuth` reads `req.cookies.token`, so `cookieParser()` must run first. The error handler needs four parameters and must come after routes so errors can reach it. Static uploads are handled before the API router.

There is no explicit 404 middleware. An unmatched Express path therefore receives Express's default 404 response. In the Docker public path, Nginx may serve `index.html` for unmatched non-API paths first.

## `req`, `res`, and `next`

Express creates a request object and response object for each HTTP request.

### `req`: incoming data

Project code uses:

- `req.body`: parsed JSON, such as message content.
- `req.params`: path values, such as `conversationId`.
- `req.query`: query-string values, such as `cursor` and `limit`.
- `req.cookies`: parsed cookies, including the JWT `token`.
- `req.headers` / `req.header()`: API-key authorization and headers.
- `req.auth`: a project extension populated by authentication middleware.
- `req.app`: the Express application, used to retrieve Socket.IO and the presence refresh function.
- `req.file`: a Multer-provided in-memory avatar upload.

[`backend/src/types/express.d.ts`](../backend/src/types/express.d.ts) augments Express's TypeScript definition so `req.auth` has a typed user ID and authentication type.

### `res`: outgoing data and request-local state

Project code uses:

- `res.status(code)`: select a status.
- `res.json(value)`: serialize JSON and end the response.
- `res.send()` / `res.status(204).send()`: end without JSON.
- `res.cookie()` and `res.clearCookie()`: create or remove the token cookie.
- `res.locals`: state shared by middleware during this request, such as `globalRole`.

`res.locals` lives only for the current HTTP request. `req.auth` does too. Neither is a global user session, and neither is shared with Socket.IO connections. Socket authentication separately writes `socket.data.userId`.

### `next`: continue or report failure

`next()` transfers control to the next matching handler. `next(error)` skips ordinary handlers and searches for an error middleware such as [`errorHandler()`](../backend/src/middleware/error-handler.ts).

A handler should return after sending a response so it cannot try to respond twice.

## Routers and path composition

[`backend/src/routes/index.ts`](../backend/src/routes/index.ts) composes feature routers. Since `app.ts` mounts it at `/api`, this declaration:

```ts
router.use("/conversations", conversationRoutes);
```

creates paths beginning `/api/conversations`.

Nested message routes demonstrate parameter merging:

```ts
router.use("/:conversationId/messages", messageRoutes);
const router = Router({ mergeParams: true });
```

Without `mergeParams: true`, the child router would not see the parent's `conversationId` in `req.params`.

## Route matching example

For `POST /api/conversations/abc/messages`:

1. `app.use("/api", router)` matches.
2. `router.use("/conversations", conversationRoutes)` matches.
3. `conversationRoutes.use(requireAuth)` verifies the cookie.
4. `/:conversationId/messages` matches and stores `abc` in `req.params`.
5. The message router matches `POST /` and calls `createMessage()`.

Express matches registration order, not filenames. Moving middleware after a route would mean that route does not receive its protection.

## Application settings as an integration bridge

`server.ts` stores runtime objects on the Express app:

```ts
app.set("io", io);
app.set("refreshPresenceSnapshots", (userIds) =>
  refreshPresenceSnapshots(io, presenceStore, userIds),
);
```

Controllers retrieve them with `req.app.get(...)`. This lets an HTTP action trigger a real-time effect without importing a second Socket.IO server. It is simple for one process, though dependency injection would make the dependency more explicit in a larger application.

## Express alternatives

- Native Node HTTP provides maximum control with more plumbing.
- Fastify offers schemas and performance-focused design.
- NestJS provides dependency injection and strong conventions, with more abstraction and setup.
- Koa provides a smaller async middleware core.

Express is a reasonable fit here because its router/middleware model is easy to combine with Socket.IO and the project already separates controllers and services manually. The repository does not record a historical selection decision; this is the technical rationale visible in the design.

## Limitations

Express does not automatically validate input, authenticate users, enforce permissions, or manage transactions. Those are application responsibilities. It also trusts proxy headers only when configured; this application does not call `app.set("trust proxy", ...)`, which matters if future logic depends on client IP or protocol behind Nginx.

## Summary

Express turns Node's HTTP server into an ordered pipeline. In TeamRoom, `app.ts` owns global middleware and route mounting, feature routers select controllers, and `server.ts` supplies the shared HTTP and Socket.IO server.
