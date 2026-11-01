# Member D: Socket.IO and Real-Time Backend Notes

This document explains the Socket.IO work implemented for TeamRoom. It is a personal technical reference for understanding the architecture, remembering why each part exists, and explaining the implementation to teammates or evaluators.

The main project README is intentionally unchanged.

## Current status

The backend currently supports:

- JWT-authenticated Socket.IO connections.
- Authorized conversation rooms.
- Authorized team rooms.
- Real-time `message:created` events.
- Real-time `task:created`, `task:updated`, and `task:deleted` events.
- Tests proving that authorized users receive events and outsiders do not.

Still to implement for the full Member D scope:

- Online presence.
- Correct presence behavior with multiple tabs and devices.
- Frontend Socket.IO connection and state updates.
- Reconnection and automatic room rejoining in the frontend.
- Firefox and Edge compatibility testing.

## The main design

REST and Socket.IO have different responsibilities:

```text
REST API                         Socket.IO
--------                         ---------
Validates input                  Announces successful changes
Checks permissions              Delivers events immediately
Writes to PostgreSQL             Sends to selected connected users
Returns the HTTP response        Avoids page refreshes and polling
```

PostgreSQL remains the source of truth. A message or task is saved first. The Socket.IO event is emitted only after the database operation succeeds.

```text
Browser sends HTTP request
          |
          v
Express validates and authorizes
          |
          v
Service writes to PostgreSQL
          |
          v
Controller receives saved object
          |
          v
Socket.IO emits to an authorized room
          |
          v
Connected clients update immediately
```

This ordering prevents clients from displaying data that was never saved.

## Why Express and Socket.IO share an HTTP server

The server starts with:

```ts
const httpServer = createServer(app);
```

`app` is the Express application. `httpServer` is the Node HTTP server that accepts network connections.

Socket.IO attaches to that server:

```ts
const io = new Server(httpServer, {
  cors: {
    origin: frontendOrigin,
    credentials: true,
  },
});
```

The same network server can now handle:

- Normal Express HTTP requests.
- Socket.IO handshakes.
- Long-lived Socket.IO connections.

`credentials: true` allows the browser to include the authentication cookie when connecting from the configured frontend origin.

## The Express-to-Socket.IO bridge

The Socket.IO server is created in `src/server.ts`, while HTTP controllers run in other files. The server instance is stored on the Express application:

```ts
app.set("io", io);
```

A controller retrieves it through its request:

```ts
const io = req.app.get("io") as Server | undefined;
```

The concepts are:

- `req` is the current Express request.
- `req.app` is the Express application handling the request.
- `.get("io")` retrieves the value stored by `app.set("io", io)`.
- `as Server | undefined` tells TypeScript that the value is a Socket.IO server or may be missing.
- `io?.` uses optional chaining. If no Socket.IO server is attached, the controller skips the broadcast without crashing.

This bridge allows a REST controller to save data and then tell Socket.IO to announce the result.

## Socket authentication

HTTP authentication and Socket.IO authentication begin separately because they are different connection types.

For a Socket.IO connection, `src/server.ts` reads the JWT from the handshake cookie:

```ts
io.use((socket, next) => {
  const cookieHeader = socket.handshake.headers.cookie;
  const token = parseCookie(cookieHeader).token;
  const payload = jwt.verify(token, jwtSecret);

  socket.data.userId = payload.userId;
  next();
});
```

The actual implementation also checks every value before using it.

`io.use()` is Socket.IO middleware. It runs before the connection is accepted.

If the cookie or JWT is invalid:

```ts
next(new Error("Authentication required"));
```

The connection is rejected.

If authentication succeeds, the user ID is stored here:

```ts
socket.data.userId = payload.userId;
```

Every socket event handler can then identify the connected user without trusting a user ID sent by the browser.

The browser must never be allowed to claim:

```ts
{ userId: "someone-else" }
```

The trusted identity comes from the signed JWT.

## HTTP authentication consistency

The HTTP `requireAuth` middleware stores the verified user in both locations used by the existing controllers:

```ts
req.auth = {
  userId: payload.userId,
  authType: "session",
};

res.locals.userId = payload.userId;
```

Task, conversation, and message controllers read `req.auth?.userId`. The middleware still sets `res.locals.userId` for compatibility with other existing middleware while the remaining backend modules are organized by the team.

## Why rooms are needed

Broadcasting every event to every connected user would expose data and waste network traffic.

Socket.IO rooms group related sockets:

```text
conversation:<conversationId>
team:<teamId>
```

Examples:

```text
conversation:8077f4c1-...
team:c2a71fe4-...
```

The prefixes prevent room-name collisions and make debugging clearer.

Room helper functions create these names consistently:

```ts
export function conversationRoom(conversationId: string) {
  return `conversation:${conversationId}`;
}

export function teamRoom(teamId: string) {
  return `team:${teamId}`;
}
```

## Authorized conversation rooms

The handlers live in `src/sockets/conversation.socket.ts`.

The frontend requests access with:

```ts
socket.emit(
  "conversation:join",
  { conversationId },
  (response) => {
    // response is { ok: true } or { ok: false, message }
  },
);
```

The backend performs these steps:

1. Validate that `conversationId` is a UUID with Zod.
2. Read the authenticated `socket.data.userId`.
3. Call `requireConversationAccess(conversationId, userId)`.
4. Join the room only when access succeeds.
5. Return an acknowledgement to the caller.

The important operation is:

```ts
await socket.join(conversationRoom(conversationId));
```

An unauthorized user never reaches this line.

The matching leave event is:

```text
conversation:leave
```

Leaving removes only that socket from the room.

## Authorized team rooms

The handlers live in `src/sockets/team.socket.ts`.

The frontend requests access with:

```ts
socket.emit("team:join", { teamId }, callback);
```

The backend:

1. Validates `teamId` as a UUID.
2. Reads the authenticated user ID from `socket.data`.
3. Calls the existing `getTeamService(teamId, userId)`.
4. Handles `TeamNotFoundError` and `TeamAccessDeniedError`.
5. Joins `team:<teamId>` after the membership check succeeds.

The existing team service is reused so REST and Socket.IO apply the same membership rules.

The matching leave event is:

```text
team:leave
```

## Acknowledgements

Join and leave events accept an optional callback called an acknowledgement:

```ts
type TeamRoomResponse =
  | { ok: true }
  | { ok: false; message: string };
```

Success:

```ts
acknowledge?.({ ok: true });
```

Failure:

```ts
acknowledge?.({
  ok: false,
  message: "You are not a member of this team",
});
```

The `?.` means the callback is optional. The server calls it when the frontend provides it.

Acknowledgements let the frontend know whether joining succeeded. Without one, the frontend might start waiting for events from a room it was never allowed to enter.

## Real-time message creation

Message creation still uses the REST endpoint. The controller validates and saves the message through `createMessageService()`.

After the service succeeds:

```ts
const io = req.app.get("io") as Server | undefined;

if (io) {
  io.to(conversationRoom(conversationId)).emit(
    "message:created",
    message,
  );
}
```

Conceptually:

```text
POST message
    |
    v
Check conversation access
    |
    v
Save message in PostgreSQL
    |
    v
Emit message:created to conversation room
```

Only sockets that previously passed the conversation access check and joined that room receive the message.

## Real-time task events

Tasks are broadcast to team rooms from `src/controllers/task.controller.ts`.

### Task created

```ts
io?.to(teamRoom(serviceResult.task.teamId)).emit(
  "task:created",
  serviceResult.task,
);
```

### Task updated

```ts
io?.to(teamRoom(serviceResult.task.teamId)).emit(
  "task:updated",
  serviceResult.task,
);
```

### Task deleted

```ts
io?.to(teamRoom(serviceResult.task.teamId)).emit(
  "task:deleted",
  serviceResult.task,
);
```

`io.to(room)` selects the sockets inside the team room. `.emit(event, payload)` sends the named event and task payload to those sockets.

The delete service was changed to return the deleted task:

```ts
const task = await prisma.task.delete({
  where: { id },
});

return {
  success: true,
  task,
};
```

The row is gone after deletion, but the returned object still contains the task ID and team ID needed for the event.

## Event contract

| Direction | Event | Payload | Purpose |
|---|---|---|---|
| Client to server | `conversation:join` | `{ conversationId }` | Request access to conversation events |
| Client to server | `conversation:leave` | `{ conversationId }` | Stop receiving that conversation's events |
| Server to client | `message:created` | Saved message | Add a new message immediately |
| Client to server | `team:join` | `{ teamId }` | Request access to team events |
| Client to server | `team:leave` | `{ teamId }` | Stop receiving that team's events |
| Server to client | `task:created` | Saved task | Add a task immediately |
| Server to client | `task:updated` | Updated task | Replace or update an existing task |
| Server to client | `task:deleted` | Deleted task | Remove the task by its ID |

Event names use `resource:action`, which keeps them predictable.

## Expected frontend behavior

The frontend will eventually connect with credentials enabled:

```ts
const socket = io(BACKEND_URL, {
  withCredentials: true,
});
```

After connecting, it joins the rooms needed by the current screen:

```ts
socket.emit("team:join", { teamId }, (response) => {
  if (!response.ok) {
    console.error(response.message);
  }
});
```

It listens for events:

```ts
socket.on("task:created", (task) => {
  // Add task to frontend state or query cache.
});

socket.on("task:updated", (task) => {
  // Replace the matching task in frontend state.
});

socket.on("task:deleted", (task) => {
  // Remove task.id from frontend state.
});
```

Listeners should be removed when the component or screen is cleaned up:

```ts
socket.off("task:created", handleTaskCreated);
```

This prevents duplicate listeners after repeated navigation or rendering.

## Disconnects and reconnects

Socket.IO removes a socket from all rooms when it disconnects. A new connection does not automatically recover the application-level room authorization performed by this backend.

Therefore, after a frontend reconnects, it must emit `team:join` and `conversation:join` again for every room it still needs.

```text
Temporary network loss
        |
        v
Socket disconnects and loses rooms
        |
        v
Socket.IO reconnects
        |
        v
Frontend requests authorized rooms again
```

This frontend reconnection behavior is still pending.

## Online presence design for the next backend feature

Presence should count active sockets per user rather than storing a single Boolean.

One user may have:

- Two browser tabs.
- A laptop and another device.
- A temporary reconnect that replaces one socket with another.

Conceptually:

```text
userId -> Set of active socket IDs
```

The user becomes online when the first socket connects. The user becomes offline only when the last socket disconnects.

```text
0 sockets -> 1 socket: emit user online
1 socket  -> 2 sockets: remain online
2 sockets -> 1 socket: remain online
1 socket  -> 0 sockets: emit user offline
```

This avoids showing a user as offline when they close one tab but still have another open.

## Tests

`tests/message-socket.test.ts` verifies:

- JWT-authenticated sockets connect.
- Conversation members can join.
- An outsider cannot join.
- The sender and recipient receive `message:created`.
- The outsider receives no message event.
- The message exists in PostgreSQL.

`tests/task-socket.test.ts` verifies:

- Team members can join a team room.
- An outsider cannot join.
- Members receive `task:created`.
- Members receive `task:updated`.
- Members receive `task:deleted`.
- The outsider receives none of those events.
- The deleted task is absent from PostgreSQL.

These are integration tests because they use the HTTP API, Socket.IO clients, authorization services, and PostgreSQL together.

## Validation commands

After a new cluster session or a cleared `/goinfre` cache:

```bash
cd /home/ilel-hla/Desktop/ft_transcendence
./scripts/setup-cluster.sh
```

For normal backend validation:

```bash
cd /home/ilel-hla/Desktop/ft_transcendence/backend
npm run typecheck
npm test
npm run build
```

The expected current test result is five passing backend tests, including the message and task Socket.IO integration tests.

## Important files

| File | Responsibility |
|---|---|
| `src/server.ts` | HTTP server, Socket.IO server, handshake JWT authentication, socket handler registration |
| `src/middleware/require-auth.ts` | HTTP JWT authentication |
| `src/sockets/conversation.socket.ts` | Authorized conversation join and leave events |
| `src/sockets/team.socket.ts` | Authorized team join and leave events |
| `src/controllers/message.controller.ts` | Saves messages and emits `message:created` |
| `src/controllers/task.controller.ts` | Saves task changes and emits task events |
| `src/services/conversation-access.service.ts` | Conversation permission checks |
| `src/services/team.service.ts` | Team membership checks reused by team sockets |
| `src/services/task.service.ts` | Task database operations and permission checks |
| `tests/message-socket.test.ts` | Message real-time integration test |
| `tests/task-socket.test.ts` | Task real-time integration test |

## Security rules to remember

1. Never trust a user ID sent in a socket event payload.
2. Use the user ID verified from the JWT and stored in `socket.data`.
3. Validate every event payload before reading it.
4. Check conversation or team access before joining a room.
5. Save to PostgreSQL before emitting an event.
6. Emit to the narrowest applicable room.
7. Return controlled errors to the client and log unexpected server errors.

## Short evaluation explanation

The backend uses Socket.IO on the same Node HTTP server as Express. A JWT middleware authenticates each socket handshake and stores the trusted user ID in `socket.data`. Clients request conversation and team rooms, and the backend checks database access before allowing the socket to join. REST services remain responsible for validation, permissions, and PostgreSQL writes. After a write succeeds, the controller retrieves the Socket.IO instance from Express and emits the saved object to the appropriate authorized room. Integration tests prove that members receive message and task events while outsiders do not.
