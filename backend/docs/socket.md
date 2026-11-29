# Member D — Socket.IO and Real-Time Backend

This guide explains the real-time backend currently implemented in TeamRoom and how the React client consumes its events.

For commands, containers, ports, and startup troubleshooting, see the [Makefile guide](../../docs/makefile.md).

## 1. What is implemented

The backend currently provides:

- JWT-authenticated Socket.IO connections.
- Automatic disconnection when the JWT expires.
- Personal, team, and conversation rooms.
- Automatic room restoration after reconnection.
- Online/offline presence for accepted friends.
- Correct presence with several tabs or devices per user.
- Presence refresh after accepting or removing a friend.
- Real-time direct and team conversation creation.
- Persistent messages followed by `message:created` broadcasts.
- The latest saved message in each authorized conversation-list entry for dashboard previews.
- Cursor-based message-history pagination.
- Real-time `task:created`, `task:updated`, and `task:deleted` events.
- Immediate room synchronization when team membership changes.
- `team:deleted` notification and room cleanup.
- Disconnection of every active user socket during logout.
- Nginx proxy support for Socket.IO/WebSocket traffic.
- Unit, integration, authorization, reconnection, and real-stack tests.

The React client now connects once inside `RealtimeProvider`, updates message history, refreshes conversation and task queries, and tracks friend presence. The dashboard uses those same queries for live task and message previews.

**Latest dashboard flow in a nutshell:** the browser reads assigned and team tasks through `GET /api/tasks` and reads authorized conversations through `GET /api/conversations`, whose entries include `lastMessage`. A successful REST write saves data first; Socket.IO then emits a message or task event. The React provider refreshes the affected query, so the dashboard changes without a page reload. After reconnect, REST refetch recovers missed events. The backend does not yet store a review queue, handoff timeline, or complete activity feed.

## 2. The main design: REST writes, Socket.IO announces

TeamRoom uses REST and Socket.IO together:

| REST/Express | Socket.IO |
|---|---|
| Receives create/update/delete commands | Announces successful changes |
| Validates body, parameters, and query values | Sends events to connected sockets |
| Authenticates and authorizes the user | Uses the already authenticated socket identity |
| Writes persistent data through Prisma | Targets rooms instead of broadcasting globally |
| Returns an HTTP status and JSON response | Updates other clients without polling |

PostgreSQL is the source of truth. Persistent data is saved before its event is emitted.

```mermaid
sequenceDiagram
    participant A as User A browser
    participant E as Express controller
    participant S as Service
    participant DB as PostgreSQL
    participant IO as Socket.IO
    participant B as User B browser

    A->>E: POST /api/... with session cookie
    E->>E: Validate and authorize
    E->>S: Call business operation
    S->>DB: Save change
    DB-->>S: Saved record
    S-->>E: Saved record
    E->>IO: Emit to authorized room
    IO-->>B: Real-time event
    E-->>A: HTTP response
```

If the database operation fails, the controller never emits the event. Clients therefore do not display a message or task that was not persisted.

## 3. Startup and the shared HTTP server

The entry point is [`src/server.ts`](../src/server.ts).

Express is wrapped in a Node HTTP server:

```ts
const httpServer = createServer(app);
const io = new Server(httpServer);
```

The same server handles:

- Normal Express HTTP requests.
- The Socket.IO handshake.
- WebSocket connections after transport upgrade.

The Socket.IO instance is attached to Express:

```ts
app.set("io", io);
```

Controllers retrieve it after a successful REST operation:

```ts
const io = req.app.get("io") as Server | undefined;
```

This is the Express-to-Socket.IO bridge. It keeps persistence in services/controllers while allowing controllers to publish the saved result.

## 4. Socket authentication

Socket authentication runs in `io.use()` before `connection` is accepted.

```text
Browser opens Socket.IO connection
        ↓
Cookie is sent in the handshake headers
        ↓
Server extracts the token cookie
        ↓
jwt.verify(token, JWT_SECRET)
        ↓
Verified payload.userId is stored in socket.data
```

The server rejects:

- A missing cookie.
- A missing token.
- An invalid signature.
- An expired token.
- A JWT without a string `userId`.

The trusted identity is stored as:

```ts
socket.data.userId = payload.userId;
```

Event handlers use `socket.data.userId`; they do not trust a `userId` supplied by the browser.

### Active JWT expiration

JWT verification normally happens only during the handshake. TeamRoom also reads `payload.exp` and schedules disconnection:

```ts
const expirationTimer = setTimeout(() => {
  socket.disconnect(true);
}, Math.max(0, tokenExpiresAt - Date.now()));
```

This prevents a socket that connected with a valid token from remaining authenticated forever after that token expires. The timer is cleared when the socket disconnects.

The behavior is covered by [`tests/socket-auth.test.ts`](../tests/socket-auth.test.ts).

## 5. Rooms and targeting

A room is a server-side group of sockets. It is not a database table and is not visible to other users.

TeamRoom uses three room types:

| Room | Example | Purpose |
|---|---|---|
| Personal room | `user:<userId>` | Reach every tab/device belonging to one user |
| Team room | `team:<teamId>` | Reach active members of a team |
| Conversation room | `conversation:<conversationId>` | Reach participants allowed to receive chat events |

Prefixes prevent collisions between IDs belonging to different domains.

### Targeting operations

```ts
io.to(room).emit(event, payload);
```

Sends an event to sockets in the room.

```ts
io.in(userRoom(userId)).socketsJoin(teamRoom(teamId));
```

Adds all currently connected sockets of that user to another room.

```ts
io.in(userRoom(userId)).socketsLeave(teamRoom(teamId));
```

Removes all of that user's active sockets from a room.

This matters when a user has several tabs: membership changes must affect every active socket, not only the socket that initiated an HTTP request.

## 6. Authorized manual room events

Manual room handlers exist in:

- [`src/sockets/conversation.socket.ts`](../src/sockets/conversation.socket.ts)
- [`src/sockets/team.socket.ts`](../src/sockets/team.socket.ts)

Supported client events:

| Client event | Validation and authorization |
|---|---|
| `conversation:join` | UUID validation plus `requireConversationAccess()` |
| `conversation:leave` | UUID validation, then leave the room |
| `team:join` | UUID validation plus `getTeamService(teamId, userId)` |
| `team:leave` | UUID validation, then leave the room |

Join handlers return acknowledgements:

```ts
{ ok: true }
```

or:

```ts
{ ok: false, message: "..." }
```

The server performs authorization before `socket.join()`. Knowing a UUID is never enough to access a private room.

## 7. Automatic room restoration after reconnection

Every new Socket.IO connection receives a new socket ID and begins without previous room membership. TeamRoom restores current memberships in [`src/sockets/membership.socket.ts`](../src/sockets/membership.socket.ts).

`getSocketMembershipsService(userId)` loads:

- Current team memberships.
- Direct conversation memberships.
- Team-conversation IDs related to current teams.

It removes duplicate conversation IDs with `Set` and joins all rooms at once:

```ts
await socket.join(rooms);
```

Removed teams and conversations are not restored because the service queries current PostgreSQL state. This is tested in [`tests/socket-membership-reconnect.test.ts`](../tests/socket-membership-reconnect.test.ts).

## 8. Presence and multiple tabs

Presence is implemented by:

- [`src/sockets/presence.store.ts`](../src/sockets/presence.store.ts)
- [`src/sockets/presence.socket.ts`](../src/sockets/presence.socket.ts)
- [`src/services/presence.service.ts`](../src/services/presence.service.ts)

### PresenceStore

The store uses:

```ts
Map<string, Set<string>>
```

Conceptually:

```text
user A → socket-1, socket-2
user B → socket-3
```

The first socket changes a user from offline to online. Closing one of several sockets keeps the user online. The final socket changes the user to offline.

```text
0 sockets → first connection → online event
1 socket  → second connection → no status change
2 sockets → one disconnects  → still online
1 socket  → final disconnects → offline event
```

### Presence events

| Event | Payload | Meaning |
|---|---|---|
| `presence:snapshot` | `{ onlineUserIds: string[] }` | Current online accepted friends for one user |
| `presence:changed` | `{ userId, status }` | A friend changed between online and offline |

Presence is visible only to accepted friends. `getAcceptedFriendIds()` queries accepted friendships in either direction.

### Friendship changes

When a friendship is accepted or removed, `friend.controller.ts` calls the function stored as:

```ts
app.set("refreshPresenceSnapshots", ...);
```

The server sends a fresh snapshot to both affected personal rooms. Outsiders receive nothing. This keeps friendship visibility and presence visibility synchronized without reconnecting.

### Presence limits

Presence is stored in process memory. Therefore:

- Everyone appears offline after a backend restart until sockets reconnect.
- The implementation is correct for one backend instance.
- Multiple backend instances would require a shared adapter/store such as Redis.

These limits are acceptable for the current single-instance Docker architecture but should be explained during evaluation.

## 9. Conversations and messages

### Conversation creation

Direct conversation creation uses the personal rooms of both participants:

```text
POST /api/conversations/direct
        ↓
Create or retrieve conversation
        ↓ only when newly created
Join both users' active sockets to conversation:<id>
        ↓
Emit conversation:created to both personal rooms
```

Team conversation creation joins every socket already in `team:<teamId>` to the new conversation room and emits `conversation:created` to that team room.

The service prevents duplicate direct conversations during concurrent requests. Existing conversations return normally without emitting a second creation event.

### Creating a message

The endpoint is:

```text
POST /api/conversations/:conversationId/messages
```

The complete workflow is:

1. `requireAuth` supplies `req.auth.userId`.
2. Zod validates the conversation ID and message body.
3. `requireConversationAccess()` confirms membership.
4. Prisma creates the message and updates the conversation timestamp in one transaction.
5. The controller emits `message:created` to `conversation:<id>`.
6. The sender receives HTTP `201` with the same saved object.

The event includes sender display data selected by the service:

- Sender ID.
- Username.
- Avatar URL.

Outsiders are excluded by both REST authorization and room membership.

### Message history and pagination

History uses:

```text
GET /api/conversations/:conversationId/messages?limit=50&cursor=<messageId>
```

The service:

- Verifies conversation access.
- Verifies that the cursor belongs to the requested conversation.
- Fetches `limit + 1` records to calculate `nextCursor`.
- Sorts deterministically with `createdAt` and `id`.
- Reverses the page for chronological UI display.

Response shape:

```json
{
  "messages": [],
  "nextCursor": null
}
```

REST retrieves durable history. Socket.IO delivers new messages after the page has loaded.

### Conversation list and dashboard previews

`GET /api/conversations` returns only DIRECT conversations with a `ConversationMember` row for the caller and TEAM conversations whose team still contains the caller. Each entry now includes `lastMessage`: the newest saved message, or `null` when the conversation is empty. It contains message content, IDs, timestamps, and the sender's ID, username, and avatar URL. The service selects one message per conversation with `createdAt` and `id` descending, while conversations are ordered by `updatedAt` descending. This is an additive response field; it needs no Prisma migration.

The dashboard shows the latest message from up to seven accessible conversations and can feature a team-chat message beside a task. It is a **conversation preview**, not a complete cross-conversation activity feed. The task review count, handoff timeline, and task-change authors shown in the design reference are not stored by the current backend.

When `message:created` arrives, `RealtimeProvider` adds the message to an open history cache and invalidates the conversation list. The active list query refetches, refreshing dashboard snippets and ordering without a page reload. `task:created`, `task:updated`, and `task:deleted` invalidate task queries, including the dashboard's assigned-task counts and team-progress cards. Reconnection invalidates both message and task data to recover missed events.

## 10. Real-time tasks

Task business rules belong to the task module. Member D's real-time layer publishes successful results.

| REST operation | Event | Target |
|---|---|---|
| Create task | `task:created` | `team:<teamId>` |
| Update task | `task:updated` | `team:<teamId>` |
| Delete task | `task:deleted` | `team:<teamId>` |

Controllers emit only after the task service succeeds. Authorization remains in the task controller/service; Socket.IO is the transport for notifying current team members.

Clients that reconnect recover missed state by requesting the current task list through REST. Socket.IO does not replay old events.

## 11. Team membership synchronization

Room membership changes immediately with team membership:

| Team action | Socket action |
|---|---|
| Create team | Creator's personal room joins the new team room |
| Add member | Member's personal room joins team and team-conversation rooms |
| Remove member | Member's personal room leaves those rooms |
| Leave team | Leaving user's sockets leave those rooms |
| Delete team | Members receive `team:deleted`, then leave related rooms |

The personal room is the bridge that updates all active tabs without needing the client to emit `team:join` manually.

## 12. Logout and disconnect behavior

Logout is an authenticated REST operation. It clears the token cookie and disconnects every socket in the user's personal room:

```ts
io?.in(userRoom(userId)).disconnectSockets(true);
```

This closes all tabs/devices for that session identity. The presence store then reaches zero sockets and friends receive the offline event.

Unexpected network loss also triggers the standard Socket.IO `disconnect` handler. Socket.IO clients can reconnect, and the server restores current rooms from PostgreSQL.

## 13. Nginx and WebSocket traffic

The Docker site is `https://localhost:8443`; `http://localhost:8080` redirects there. Nginx proxies `/socket.io/` to `backend:3000` with WebSocket upgrade headers.

Important directives in [`nginx/nginx.conf`](../../nginx/nginx.conf):

```nginx
proxy_http_version 1.1;
proxy_set_header Upgrade $http_upgrade;
proxy_set_header Connection "upgrade";
```

They allow an HTTP Socket.IO handshake to upgrade to a long-lived WebSocket connection.

Nginx also proxies:

- `/api/` for REST.
- `/uploads/` for avatar files.
- `/health` for readiness/liveness checks.

Using one public origin simplifies cookies and browser integration.

## 14. Main events reference

### Client to server

| Event | Input | Result |
|---|---|---|
| `conversation:join` | `{ conversationId }` | Authorized socket joins conversation room |
| `conversation:leave` | `{ conversationId }` | Socket leaves conversation room |
| `team:join` | `{ teamId }` | Authorized socket joins team room |
| `team:leave` | `{ teamId }` | Socket leaves team room |

### Server to client

| Event | Emitted when |
|---|---|
| `presence:snapshot` | Connect, reconnect, friendship acceptance/removal |
| `presence:changed` | Friend becomes online or fully offline |
| `conversation:created` | A new direct/team conversation is persisted |
| `message:created` | A message is persisted |
| `task:created` | A task is persisted |
| `task:updated` | A task update is persisted |
| `task:deleted` | A task deletion succeeds |
| `team:deleted` | A team deletion succeeds |

## 15. Testing

Run the backend suite from `backend/` with the required local services and environment configured:

```bash
cd backend
npm test
```

The Nginx stack test is [`tests/nginx-stack.test.ts`](../tests/nginx-stack.test.ts). The root Makefile currently has no `test` or `test-e2e` target. That test needs a running stack and a reachable `NGINX_BASE_URL`; account for the local self-signed HTTPS certificate when configuring its Node test process.

Important tests include:

- `socket-auth.test.ts`: missing/invalid/expired JWT and active expiration.
- `message-socket.test.ts`: authorized message delivery and outsider isolation.
- `conversation-created-socket.test.ts`: conversation delivery and auto-join.
- `presence-store.test.ts`: multi-socket state transitions.
- `presence-integration.test.ts`: friend-only presence and multiple tabs.
- `presence-friendship-refresh.test.ts`: snapshots after friendship changes.
- `socket-membership-reconnect.test.ts`: room restoration from current memberships.
- `task-socket.test.ts`: authorized task events.
- `team-membership-socket-rooms.test.ts`: live membership synchronization.
- `team-deleted-socket.test.ts`: deletion notification and room cleanup.
- `logout-socket.test.ts`: all sockets disconnect on logout.
- `nginx-stack.test.ts`: real REST, Socket.IO, presence, reconnection, task, and logout flow through Nginx.

## 16. Current limits and client behavior

Verified backend limits:

- Presence is memory-only and single-instance.
- Socket.IO events are not a durable event queue.
- Missed task/message events must be recovered through REST.
- There is no client-generated idempotency key for retrying message creation.
- Dashboard `lastMessage` is one message per conversation; a complete activity feed would need its own authorized query and task activity records.

The current frontend creates one Socket.IO client for the signed-in app, subscribes in `RealtimeProvider`, removes listeners on unmount, and refetches durable data after reconnect. Browser compatibility testing is deferred.

## 17. Evaluation explanation

A concise explanation for an evaluator:

> TeamRoom uses REST for validated, authorized, persistent mutations and Socket.IO for immediate notifications. Sockets authenticate with the JWT session cookie, store the verified user ID in `socket.data`, and join authorized personal, team, and conversation rooms. Messages and tasks are saved before events are emitted. Presence tracks a set of socket IDs per user, so multiple tabs behave correctly. Reconnection restores current rooms from PostgreSQL, membership changes update active sockets immediately, and logout disconnects every socket belonging to the user. Nginx exposes REST, uploads, and WebSocket traffic through one public origin.
