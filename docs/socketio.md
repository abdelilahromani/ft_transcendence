# Socket.IO

## Why persistent communication exists

HTTP normally lets the client initiate one request and receive one response. Chat, presence, and task synchronization need the server to notify browsers when another user acts. A WebSocket is a long-lived, full-duplex connection: both sides can send frames at any time after an HTTP upgrade.

Socket.IO is a higher-level real-time library. It adds named events, JSON serialization, rooms, acknowledgements, heartbeats, automatic reconnection on the client, and fallback transports through Engine.IO.

Socket.IO is not the native WebSocket protocol. Both endpoints normally use a compatible Socket.IO implementation.

## Socket.IO versus alternatives

| Approach | Direction | Fit for TeamRoom |
|---|---|---|
| Polling | Client repeatedly asks | Simple but delayed and wasteful for presence/chat |
| Server-Sent Events | Server → client over HTTP | Good for one-way streams; writes still use HTTP and room semantics are application work |
| Native WebSocket | Both directions | Small protocol surface, but reconnection, rooms, and acknowledgements must be built |
| Socket.IO | Both directions | Adds the exact connection and room tools this backend uses |

The repository does not record the team's historical selection decision. The technical rationale is the room-based delivery, connection recovery support, and acknowledgements visible in the implementation.

## Initialization on the HTTP server

[`backend/src/server.ts`](../backend/src/server.ts) creates one Node HTTP server and attaches both protocols:

```ts
const httpServer = createServer(app);
const io = new Server(httpServer);
app.set("io", io);
```

```mermaid
flowchart TB
    TCP[Port 3000 / one Node HTTP server]
    TCP -->|ordinary request| EX[Express app]
    TCP -->|/socket.io handshake and transport| IO[Socket.IO server]
    EX -->|req.app.get io| IO
```

Creating a separate `app.listen()` would create a different HTTP server and Socket.IO would not share the same port. The current `createServer(app)` structure is therefore essential.

The server uses the default Socket.IO namespace `/` and default Engine.IO configuration. No custom namespaces are implemented.

## Connection handshake and identity

A Socket.IO client first contacts `/socket.io/` over HTTP. Engine.IO negotiates transport; it may begin with HTTP long-polling and upgrade to WebSocket. Nginx forwards that path and its upgrade headers to the backend.

Before the connection event, `io.use(...)` authenticates the handshake cookie. A valid JWT puts `userId` and token expiration on `socket.data`. Invalid handshakes call `next(new Error("Authentication required"))`, causing a client-side `connect_error`.

`socket.data` is private server-side state associated with this particular connection. It differs from `req.auth`, which exists only during one Express request.

## Connection lifecycle

```mermaid
sequenceDiagram
    participant C as Socket.IO client
    participant A as JWT handshake middleware
    participant S as connection handler
    participant P as PresenceStore
    participant DB as PostgreSQL
    participant R as Socket rooms

    C->>A: handshake + token cookie
    A->>A: verify signature, expiration, userId
    A->>S: authenticated socket.data
    par presence registration
      S->>R: join user:userId
      S->>P: connect(userId, socket.id)
      S->>DB: load accepted friends
      S-->>C: presence:snapshot
    and membership restoration
      S->>DB: load teams and conversations
      S->>R: join team:* and conversation:* rooms
    end
    S->>S: register join/leave event handlers
    Note over C,S: connection remains active
    C--xS: disconnect or token expiry
    S->>P: remove this socket ID
    S-->>R: Socket.IO automatically leaves rooms
```

The initialization branches are started concurrently and errors are logged. Consequently, a socket can be connected before asynchronous room restoration finishes. Clients should not assume every room is ready at the exact `connect` callback; a snapshot or explicit acknowledged join can provide a synchronization point where needed.

## Rooms

A room is a server-side set of socket IDs. Joining a room does not create a new network connection.

TeamRoom uses predictable names:

- `user:<userId>`: every active tab/device for one user;
- `team:<teamId>`: active sockets of current team members;
- `conversation:<conversationId>`: sockets allowed to receive that conversation.

```mermaid
flowchart LR
    A1[Alice tab 1] --> UA[user:alice]
    A2[Alice tab 2] --> UA
    A1 --> T[team:42]
    A2 --> T
    B[Bob phone] --> UB[user:bob]
    B --> T
    A1 --> C[conversation:99]
    A2 --> C
    B --> C
```

`io.to(room).emit(...)` sends to all sockets in a room. `socket.emit(...)` targets one connection. `io.in(userRoom).socketsJoin(teamRoom)` makes all sockets in the first room join the second. That is how a team creation/add-member HTTP action updates already-connected tabs immediately.

Rooms are local to Socket.IO's current server process. A multi-instance deployment needs a shared adapter such as Redis so rooms and broadcasts span instances.

## Authorization before room membership

Room names are not secrets. A malicious client can emit a forged ID, so join handlers validate and authorize every request.

[`registerConversationSocket()`](../backend/src/sockets/conversation.socket.ts):

1. validates `{ conversationId: UUID }` with a strict Zod object;
2. confirms `socket.data.userId` exists;
3. calls `requireConversationAccess()`;
4. joins only after the database check;
5. acknowledges success or a safe error.

[`registerTeamSocket()`](../backend/src/sockets/team.socket.ts) follows the same pattern and calls `getTeamService(teamId, userId)`, which requires membership.

Leave events only validate the ID and leave the room. Leaving grants no privilege and is safe; it merely stops delivery to that socket.

## Automatic membership restoration

[`restoreSocketMembershipRooms()`](../backend/src/sockets/membership.socket.ts) calls [`getSocketMembershipsService()`](../backend/src/services/socket-membership.service.ts). Two queries run concurrently:

- current team memberships and each team's conversation;
- explicit conversation memberships, principally direct conversations.

It deduplicates conversation IDs and joins all rooms in one `socket.join(rooms)` call. Reconnecting clients therefore regain current memberships without replaying manual joins. Removed memberships are absent from the query, so stale rooms are not restored.

Live membership changes also update active sockets:

- team creation joins the creator;
- adding a member joins all their active sockets to the team and existing team conversation;
- leaving/removal makes all their active sockets leave both rooms;
- team deletion emits `team:deleted`, then removes members from rooms.

## Presence and multiple tabs

[`PresenceStore`](../backend/src/sockets/presence.store.ts) maps each user ID to a set of socket IDs. First connection means offline → online; final disconnection means online → offline. Closing one of two tabs does not produce a false offline event.

Presence visibility uses accepted friendships from PostgreSQL. On connection, a socket receives `presence:snapshot` containing online accepted-friend IDs. Friends receive `presence:changed` when the user crosses the first/last socket boundary.

When a friendship is accepted or removed, HTTP controllers call the `refreshPresenceSnapshots` function stored on Express. Both users' personal rooms receive recalculated snapshots, so all tabs update.

Friendship create, accept, reject, cancel, and remove actions also emit `friendship:changed` to both participants' personal rooms after the database change succeeds. `RealtimeProvider` invalidates the friends, incoming requests, and outgoing requests queries; the People page and sidebar badge then refetch current data. The sidebar does not poll for requests. A reconnect triggers the same refetch to recover changes missed while offline.

This store is in memory. It resets on restart and does not coordinate multiple backend replicas.

## Acknowledgements and error handling

Join/leave event acknowledgements have this shape:

```ts
type RoomResponse =
  | { ok: true }
  | { ok: false; message: string };
```

The optional callback gives the initiating client a request-like result. Unexpected errors are logged and converted to a generic message. Server-originated notification events (`message:created`, task events) do not request client acknowledgements, so delivery is best-effort.

## Implemented event catalogue

| Direction | Event | Payload / purpose | Target |
|---|---|---|---|
| Client → server | `conversation:join` | `{ conversationId }`; authorized room join | Calling socket |
| Client → server | `conversation:leave` | `{ conversationId }`; room leave | Calling socket |
| Client → server | `team:join` | `{ teamId }`; authorized room join | Calling socket |
| Client → server | `team:leave` | `{ teamId }`; room leave | Calling socket |
| Server → client | `presence:snapshot` | `{ onlineUserIds }` | One socket or all sockets of refreshed user |
| Server → client | `presence:changed` | `{ userId, status }` | Accepted friends' personal rooms |
| Server → client | `friendship:changed` | `{ friendshipId }`; refetch friendship lists | Both participants' personal rooms |
| Server → client | `conversation:created` | Persisted conversation | Participant personal rooms or team room |
| Server → client | `message:created` | Persisted message plus sender display data | Conversation room |
| Server → client | `task:created` | Persisted task | Team room |
| Server → client | `task:updated` | Persisted task | Team room |
| Server → client | `task:deleted` | Deleted task representation | Team room |
| Server → client | `team:deleted` | `{ teamId }` | Former members' personal rooms |

There is no client-to-server “send message” socket event. Message writes use HTTP; Socket.IO distributes the result.

## Reconnection and missed events

The Socket.IO client library can reconnect automatically, but server state is rebuilt from JWT and PostgreSQL. The backend does not replay events missed while disconnected. Durable clients must refetch conversation, message, task, and friendship state after reconnect. Presence sends a fresh snapshot, which is a state recovery mechanism rather than an event replay.

## Security and operational limits

- JWT is checked at handshake and active sockets are disconnected at token expiration.
- Logout disconnects every socket in the user's personal room.
- Join events validate input and query authorization.
- Broadcasts target rooms rather than all clients.
- No per-event rate limit exists for join/leave events.
- In-memory presence and default room adapter support a single backend instance only.
- The server logs user and socket identifiers on connect; production logging policy should decide whether that is appropriate.
- A stray `0` follows one `next(new Error(...))` call in `server.ts`. It is harmless unreachable expression behavior but should be treated as a source-quality issue, not part of the design.

## Client implementation status

`frontend/src/realtime/socket.ts` creates the authenticated client with `autoConnect: false`; `RealtimeProvider.tsx` registers listeners before connecting and removes them on unmount. It updates cached message history, invalidates conversation/task queries, and tracks presence from snapshot and change events. The dashboard reads those queries for live task and latest-message previews. Backend integration tests cover authentication, rooms, messages, tasks, presence, logout, and reconnect.

## Summary

Socket.IO shares the Node HTTP server, authenticates its own handshake, associates identity with `socket.data`, restores database-derived rooms, tracks multiple sockets per user, and targets events through user/team/conversation rooms. Durable truth remains in PostgreSQL; reconnecting clients must refetch missed state.
