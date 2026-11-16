# Node.js and TypeScript

## JavaScript, TypeScript, and Node.js

JavaScript is the language executed by the runtime. TypeScript adds compile-time types to JavaScript source. Node.js is the runtime that provides the event loop, HTTP server, filesystem access, timers, cryptography, and package ecosystem used by the backend.

TypeScript does not remain as a runtime security layer. Types are erased during compilation. If a browser sends `{ "limit": "banana" }`, the TypeScript type cannot reject it; Zod must validate the runtime value. See [validation-zod.md](validation-zod.md).

The backend declares ESM with `"type": "module"` in [`backend/package.json`](../backend/package.json). Its imports use modern `import` syntax.

## Why this stack fits TeamRoom

Node.js is well suited to I/O-heavy applications: HTTP requests, database calls, WebSocket connections, and file operations spend much of their time waiting. TypeScript adds editor feedback and catches invalid property access and mismatched function contracts before execution.

The technical rationale is visible in the project:

- Express and Socket.IO both run on one Node HTTP server.
- Prisma returns typed database records.
- Zod can infer TypeScript input types.
- `async` controllers can await database operations without blocking every connection.

Alternatives include JavaScript without types, Deno/Bun as runtimes, or another language such as Go or Java. They can all build this system. This repository benefits from using one language across React and the backend and from the mature Express/Socket.IO ecosystem.

## The event loop

Node.js normally executes JavaScript callbacks on one main event-loop thread. Slow network and database work is delegated to the operating system or libraries. When it completes, its promise continuation is scheduled.

```mermaid
flowchart LR
    A[Request callback starts] --> B[Start Prisma query]
    B --> C[await yields control]
    C --> D[Event loop serves other work]
    DB[(PostgreSQL)] --> E[Promise settles]
    D --> E
    E --> F[Continue controller]
    F --> G[Send response and emit event]
```

`await` does not make the database synchronous. It pauses only that async function. This matters for chat: many users can wait for inserts concurrently.

CPU-heavy work is different. Image processing through Sharp can consume CPU even though the API is asynchronous. Large workloads would need worker processes or a job queue. The current avatar middleware limits uploads to 2 MiB, reducing that risk.

## Promises and `async`/`await`

A promise represents a future success or failure. An `async` function always returns a promise. In [`createMessageService()`](../backend/src/services/message.service.ts), Prisma's transaction is awaited:

```ts
const [message] = await prisma.$transaction([
  prisma.message.create({ /* ... */ }),
  prisma.conversation.update({ /* ... */ }),
]);
return message;
```

If either operation fails, the promise rejects and the transaction rolls back. The controller catches the rejection. Known domain errors become 4xx responses; unknown errors are passed to Express with `next(error)`.

Common mistakes are forgetting `await`, failing to return after sending an error response, and starting asynchronous work without handling rejection. In [`server.ts`](../backend/src/server.ts), registration functions are deliberately invoked with `void ...catch(...)` because the connection callback itself is not awaited by Socket.IO.

## Development, type checking, and production builds

The backend scripts are defined in [`backend/package.json`](../backend/package.json):

| Command | Tool | Purpose |
|---|---|---|
| `npm run dev` | `tsx watch src/server.ts` | Execute TypeScript directly and restart on changes |
| `npm run typecheck` | `tsc --noEmit` | Check types without producing JavaScript |
| `npm run build` | `tsup src/server.ts ...` | Bundle production JavaScript into `dist/` |
| `npm run start` | `node dist/server.js` | Execute the compiled bundle |
| `npm test` | `tsx --test` | Run TypeScript tests with Node's test runner |

`tsx` executes TypeScript during development. `tsc` checks the whole configured project. `tsup` uses the TypeScript configuration while bundling the application entry point. Node production execution does not read `.ts` files; it starts `dist/server.js`.

## Important TypeScript configuration

[`backend/tsconfig.json`](../backend/tsconfig.json) configures:

- `target: "ES2022"`: emit/use modern JavaScript supported by Node 22.
- `module: "ESNext"`: preserve ESM semantics.
- `moduleResolution: "bundler"`: resolve imports as the build tool does.
- `strict: true`: enable strict null, parameter, and assignment checks.
- `esModuleInterop: true`: smoother imports from CommonJS packages.
- `sourceMap: true`: map production stack traces back toward source.
- `skipLibCheck: true`: skip checking third-party declaration internals.
- `include`: source, tests, Prisma scripts, and Prisma config.

`node_modules/` contains installed packages and their types. It is generated from lockfiles and should not contain project source. `dist/` contains build output and is also generated.

## Exact startup lifecycle

```mermaid
sequenceDiagram
    participant Cmd as npm/Node
    participant Server as src/server.ts
    participant App as src/app.ts
    participant HTTP as Node HTTP server
    participant IO as Socket.IO
    participant DB as PostgreSQL

    Cmd->>Server: tsx watch or node dist/server.js
    Server->>App: import Express app
    App->>App: register global middleware and /api router
    Server->>HTTP: createServer(app)
    Server->>IO: new Server(httpServer)
    Server->>IO: register handshake middleware and connection handler
    Server->>HTTP: listen(PORT)
    Note over DB: Prisma connects lazily when a query runs
```

The first executed project entry is [`backend/src/server.ts`](../backend/src/server.ts). Imports are evaluated first, so [`app.ts`](../backend/src/app.ts) builds the Express middleware chain before `httpServer.listen()` accepts traffic.

The order matters:

1. Environment variables are loaded before configuration is read.
2. Express is fully configured before it is passed to `createServer()`.
3. Socket.IO attaches to that same server before listening.
4. `app.set("io", io)` makes the live server available to HTTP controllers.
5. The JWT handshake middleware is registered before the connection handler, so unauthenticated sockets never reach room logic.
6. Prisma creates one shared client; an actual database connection is needed when the first query runs.

## Shutdown behavior and limitations

The code calls `listen()` but does not install explicit `SIGTERM`/`SIGINT` handlers to stop accepting requests, disconnect Socket.IO, and close Prisma gracefully. Containers can still terminate the process, but graceful shutdown is an improvement opportunity for production operation.

TypeScript prevents many programmer mistakes, but it cannot ensure environment variables exist or browser data is valid. `server.ts` explicitly checks `JWT_SECRET`; `DATABASE_URL` uses a non-null assertion and fails later if invalid.

## Summary

Node.js supplies the asynchronous runtime, TypeScript checks developer contracts, `tsx` runs development source, `tsc` checks it, and `tsup` builds the production bundle. The event loop lets one process coordinate many waiting HTTP, Socket.IO, and database operations efficiently.
