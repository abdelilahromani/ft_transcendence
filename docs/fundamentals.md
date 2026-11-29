# Backend fundamentals

## Client and server

A **client** asks for data or an action. In TeamRoom, the client is normally the React application running in a browser. A **server** accepts those requests, checks whether they are valid and permitted, reads or changes data, and replies.

The frontend cannot be the security authority. A user can edit browser JavaScript, call an endpoint directly, or forge a Socket.IO event. The backend must therefore repeat validation and authorization even when the UI already hides forbidden buttons.

| Frontend responsibility | Backend responsibility |
|---|---|
| Render pages and forms | Validate untrusted input |
| Collect user actions | Authenticate the user |
| Send HTTP requests and listen for events | Enforce team/conversation permissions |
| Keep short-lived UI state | Persist authoritative data in PostgreSQL |
| Present errors | Choose safe HTTP errors and event acknowledgements |

## How TeamRoom communicates

TeamRoom uses two related communication styles:

- **HTTP/REST** for commands and durable reads: login, create a message, list history, manage teams, update tasks.
- **Socket.IO** for immediate notifications and connection state: `message:created`, task changes, presence, and room membership.

This is a deliberate hybrid. HTTP gives each operation one clear request and response. Socket.IO keeps a long-lived connection so the server can notify other users without polling.

```mermaid
sequenceDiagram
    participant UI as Browser UI
    participant API as Express API
    participant DB as PostgreSQL
    participant IO as Socket.IO
    participant Peer as Other browser

    UI->>API: POST /api/conversations/:id/messages
    API->>DB: Validate access and insert message
    DB-->>API: Saved message with ID and timestamp
    API->>IO: emit message:created to conversation room
    IO-->>UI: message:created
    IO-->>Peer: message:created
    API-->>UI: 201 Created + saved message
```

The message is saved before it is broadcast. Recipients therefore receive a database-backed object, and a later history request can recover the same message.

## Requests and responses

An HTTP request contains:

- a method such as `GET`, `POST`, `PATCH`, or `DELETE`;
- a path such as `/api/teams`;
- headers, including cookies and content type;
- optional path parameters, query parameters, or a body.

An HTTP response contains a status code, headers, and usually JSON. For example, [`createMessage()`](../backend/src/controllers/message.controller.ts) returns `201` with the created message. If the authenticated user is outside the conversation, the controller maps the service error to `403`.

Socket.IO events have event names and payloads instead of HTTP methods and status codes. Join events also use acknowledgement callbacks:

```ts
socket.emit("conversation:join", { conversationId }, (reply) => {
  // reply is { ok: true } or { ok: false, message: string }
});
```

The server implementation is in [`registerConversationSocket()`](../backend/src/sockets/conversation.socket.ts).

## Why the database exists

Memory disappears when a process restarts. PostgreSQL stores durable facts:

- users and password hashes;
- friendships;
- teams, members, and team roles;
- tasks;
- conversations, members, and messages;
- API-key hashes.

Online presence is different. [`PresenceStore`](../backend/src/sockets/presence.store.ts) intentionally keeps active socket IDs in memory because presence describes the current process's live connections. A server restart makes everyone temporarily offline until clients reconnect.

## TeamRoom architecture

```mermaid
flowchart TB
    subgraph Browser
      R[React UI]
      SC[Socket.IO client - dependency available]
    end

    subgraph PublicContainer[Nginx container]
      Static[Static React files]
      Proxy[Reverse proxy]
    end

    subgraph BackendContainer[Backend container]
      HTTP[Node HTTP server]
      EX[Express application]
      IO[Socket.IO server]
      RT[Routes and middleware]
      CT[Controllers]
      SV[Services]
      PC[Prisma Client]
      UP[Avatar files /app/uploads]
    end

    DB[(PostgreSQL container)]

    R -->|/| Static
    R -->|/api and /uploads| Proxy
    SC -->|/socket.io| Proxy
    Proxy --> HTTP
    HTTP --> EX
    HTTP --> IO
    EX --> RT --> CT --> SV --> PC --> DB
    CT --> IO
    Proxy --> UP
```

The React frontend includes direct/team chat screens and a Socket.IO client in `frontend/src/realtime`. Its provider applies live message and presence changes and refreshes conversation/task queries; the backend real-time infrastructure is also covered by integration tests.

## Module relationships

The repository divides responsibilities by technical layer rather than by team-member folders:

- Authentication supplies trusted `userId` values used by every protected domain.
- Team membership controls access to team data, task changes, team conversations, and team rooms.
- Prisma owns shared persistence for all domains.
- Real-time controllers emit events only after another domain's service succeeds.
- Friendship data determines who receives presence events.

This creates dependency boundaries. Socket code does not decide who owns a task; the task service does. The task controller then sends the successful result to the authorized team room.

## Alternatives

A monolithic server-rendered application could generate HTML instead of serving a React application. Pure REST with polling could avoid WebSockets, but presence and live updates would be delayed and waste repeated requests. A microservice architecture could split chat, auth, and tasks into separate services, but it would add network failures, distributed transactions, and operational work that this project does not need.

## Limitations to understand

- A single backend instance owns in-memory presence. Multiple replicas would need a shared Socket.IO adapter and shared presence state.
- Docker Nginx redirects HTTP on port 8080 to HTTPS on port 8443 using a local self-signed certificate.
- The browser client depends on REST refetching after reconnect because Socket.IO does not replay missed events.
- Socket events are notifications, not a substitute for database history. Clients should refetch after gaps or reconnection.

## Summary

TeamRoom treats PostgreSQL as the durable truth, HTTP as the command and query channel, and Socket.IO as the live notification channel. Express and services enforce trust boundaries; the browser is an untrusted client that presents the result.
