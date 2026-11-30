# Chat and real-time workflows

## The central design

TeamRoom separates **commands and persistence** from **notifications**:

- REST endpoints validate, authorize, save, and return results.
- Socket.IO announces saved results to currently connected recipients.
- REST history lets clients load initial state and recover missed events.

This pattern avoids maintaining two separate write paths and makes PostgreSQL authoritative.

## Direct conversations

`POST /api/conversations/direct` accepts `{ recipientId }`.

[`createDirectConversationService()`](../backend/src/services/conversation.service.ts):

1. rejects a conversation with self;
2. verifies the recipient exists;
3. sorts the two user IDs and builds `directKey`;
4. returns an existing conversation if that unique key exists;
5. otherwise creates a DIRECT conversation and two `ConversationMember` rows;
6. catches a unique-conflict race and retrieves the winner.

```mermaid
sequenceDiagram
    participant A as User A
    participant API as Conversation controller/service
    participant DB as PostgreSQL
    participant IO as Socket.IO
    participant B as User B

    A->>API: POST /conversations/direct {recipientId: B}
    API->>DB: find B, lookup sorted directKey
    API->>DB: create conversation + two members
    DB-->>API: persisted conversation
    API->>IO: join user:A and user:B sockets to conversation room
    IO-->>A: conversation:created
    IO-->>B: conversation:created
    API-->>A: 201 conversation
```

Only newly created conversations emit `conversation:created`. Repeated requests return `200` and the existing record. The database unique key prevents duplicates even if A and B create the conversation concurrently.

A direct conversation does not require friendship in the current service. Any authenticated user can start one with an existing user ID. Whether direct messaging should require accepted friendship is a product/security policy not currently enforced.

## Team conversations

`POST /api/conversations/team` accepts `{ teamId }`. The service checks that the team exists and the caller is a current member. `teamId` is unique on Conversation, so there is at most one team conversation.

When it is newly created, every socket already in `team:<teamId>` is joined to `conversation:<conversationId>` and receives `conversation:created`. Team access is always derived from current `TeamMember` rows, not ConversationMember rows.

## Sending a message

Messages use HTTP, not a client-originated socket event:

```mermaid
sequenceDiagram
    participant Sender
    participant Auth as JWT middleware
    participant MC as Message controller
    participant Access as Conversation access
    participant DB as Prisma/PostgreSQL
    participant IO as Socket.IO room
    participant Receiver

    Sender->>Auth: POST /conversations/:id/messages + cookie
    Auth->>MC: req.auth.userId
    MC->>MC: validate conversation UUID and content
    MC->>Access: requireConversationAccess(id, userId)
    Access->>DB: direct member or current team member?
    DB-->>Access: allowed
    MC->>DB: transaction: insert message + touch conversation
    DB-->>MC: committed message with sender display data
    MC->>IO: message:created
    IO-->>Sender: saved message
    IO-->>Receiver: saved message
    MC-->>Sender: 201 saved message
```

### Message validation

[`createMessageValidator`](../backend/src/validators/message.validator.ts) trims content, requires at least one character, caps it at 2,000, and rejects unknown body fields.

### Authorization

[`requireConversationAccess()`](../backend/src/services/conversation-access.service.ts) checks:

- DIRECT: an explicit ConversationMember row for the user;
- TEAM: a current TeamMember row through the related team.

The same function is used for message history and explicit socket conversation joins, keeping the rule consistent.

### Persistence and ordering

The service transaction inserts the message and updates `Conversation.updatedAt`, causing recently active conversations to move first in conversation lists. The message response includes sender ID, username, and avatar URL.

Messages have database timestamps. The history query orders by `createdAt` and then `id`, making ordering deterministic when timestamps tie. Live clients should use the server record, not a local client timestamp, as authority.

### Save before broadcast

Broadcast happens only after `await createMessageService(...)` resolves. This prevents recipients from seeing a message that rolled back. It also assigns the real database ID and timestamps before delivery.

A crash can still occur after commit but before emit. Socket.IO notifications have no durable queue or client acknowledgement here. History refetch is the recovery path.

### Duplicate prevention

Direct conversation duplication is prevented. Message duplication is not: there is no client-generated idempotency key or unique request ID. Retrying a POST after an ambiguous network failure can create a second message. The UI can reduce accidental repeats, but robust idempotency would require a persisted client message ID or idempotency key.

## Message history

`GET /api/conversations/:conversationId/messages?cursor=...&limit=...` defaults to 50 and caps at 100.

The algorithm:

1. authorize conversation access;
2. if a cursor exists, ensure that message belongs to this conversation;
3. fetch newest-first with `take = limit + 1`;
4. use the extra row to calculate `hasMore`;
5. select `nextCursor` from the oldest returned message;
6. reverse the page into chronological order.

```mermaid
flowchart LR
    Q[Request newest page limit 3] --> D[DB returns 4 newest descending]
    D --> H[4 > 3, so more exists]
    H --> P[Keep 3 and set cursor to oldest kept ID]
    P --> R[Reverse for chronological UI order]
```

A client prepends older pages above existing messages. New live events append at the bottom. After reconnection, it should fetch current history and deduplicate by message ID.

## Conversation previews and the dashboard

For the unread badges beside Messages, direct chats, and team chats, see [Message notifications and unread counts](message-notifications.md). That guide follows the Socket.IO event, the conversation refetch, and the persisted read point.

`GET /api/conversations` lists only conversations the caller may access. Each entry includes `lastMessage`, the newest saved message with sender display data, or `null` for an empty conversation. This adds no database field or migration: the service selects one existing message per conversation. Conversation ordering uses `updatedAt`, which the message transaction updates after a send.

The signed-in dashboard uses this list for one snippet per recent conversation and a featured team-chat quote. Assigned/open task counts and work-in-progress cards come from the existing filtered task endpoint. This is not a full activity feed: the backend has no task-change actor history, review queue, or handoff timeline.

The React `RealtimeProvider` handles `message:created` by updating any open message history and invalidating the conversation list, so active dashboard previews refetch. Task events invalidate `tasks` queries. On reconnect, the client invalidates conversation, message, and task data to recover changes missed while offline.

## Online/offline presence

Presence is connection state, not a User column. One user can have several sockets:

```text
Alice -> { tabSocket, phoneSocket }
```

The first socket triggers `online`; removing only one leaves Alice online; removing the final socket triggers `offline`. Accepted friendship queries choose recipients, preventing global presence exposure.

The sequence has race protection: after loading friends during disconnect, the code checks `presenceStore.isOnline(userId)` again. If the user reconnected while the query was pending, it avoids broadcasting a stale offline state.

Friend acceptance/removal refreshes snapshots for both user rooms. This integrates friendship persistence with live presence without putting friendship business logic inside the socket module.

## Real-time task synchronization

Task commands use Member C's HTTP/service logic; real-time delivery is added by the controller after success.

```mermaid
sequenceDiagram
    participant User
    participant TC as Task controller
    participant TS as Task service
    participant DB as PostgreSQL
    participant IO as team room
    participant Team as Other team clients

    User->>TC: POST/PUT/DELETE task
    TC->>TS: userId + validated input
    TS->>DB: check membership/role and change task
    DB-->>TS: committed task
    TS-->>TC: success result
    TC->>IO: task:created / updated / deleted
    IO-->>Team: persisted task event
    TC-->>User: HTTP result
```

Task authorization belongs to the task service:

- the controlling team admin or a MANAGER can create and manage tasks;
- an assignee can perform a status-only update;
- an assignee must be a member of the team;
- reads are limited to team members.

The Socket.IO layer targets `team:<teamId>`; it does not recompute task permissions. Room membership has already been authorized/restored from team membership.

Missed task events are not replayed. A reconnecting UI must refetch task REST data.

## Team membership and real-time consistency

When team membership changes through HTTP, controllers synchronize active rooms:

- **Create team:** all creator sockets join the team room immediately.
- **Add member:** all target user sockets join team and existing team-conversation rooms.
- **Leave/remove:** all target user sockets leave both rooms.
- **Delete team:** former member rooms receive `team:deleted`, then their sockets leave team/conversation rooms.

This prevents a removed user from continuing to receive broadcasts through a stale live socket. Reconnect restoration provides a second line of consistency from current database state.

## Integration across domains

| Domain capability | Real-time dependency |
|---|---|
| Authentication/profile | JWT supplies identity; message payloads include sender display data |
| Friends | Accepted friendships define presence visibility |
| Teams/permissions | Membership defines team/conversation rooms and task delivery |
| Tasks/database | Services commit business changes; controllers emit the results |
| Chat | Conversation rules and Prisma models provide persistence; Socket.IO distributes |

If another service rejects or fails, its controller does not emit the corresponding success event. If presence friend loading fails, the socket stays connected but the error is logged and that snapshot/change may be missing.

## HTTP versus Socket.IO responsibilities

| Operation | HTTP | Socket.IO |
|---|---|---|
| Create/list conversations | Yes | Notify `conversation:created` |
| Send message | Yes | Notify `message:created` |
| Load message history | Yes | No |
| Create/update/delete task | Yes | Notify task event |
| Join/leave rooms manually | No | Yes, acknowledged |
| Presence state | No durable endpoint | Snapshot/change events |
| Authentication | Cookie on every request | Cookie during handshake + expiry timer |

## Current client and browser status

The backend flows are implemented and covered by backend integration tests, including an Nginx-stack test. The React app connects through Socket.IO, updates chat history from message events, and shows friend presence from snapshot and change events.

Firefox and Edge compatibility testing is deferred. It will require checking cookie policy, proxy upgrade handling, reconnection behavior, and the full UI in both browsers.

## Consistency and race considerations

- Unique `directKey` handles concurrent direct-conversation creation.
- Message transaction keeps insert and conversation activity timestamp together.
- Presence rechecks online state after asynchronous friend loading.
- A membership change updates current rooms, and reconnect rebuilds from the database.
- Message POST retries are not idempotent.
- Commit-to-emit has a crash window; no outbox exists.
- Presence cannot be consistent across several backend instances without shared state.
- Asynchronous room restoration may finish shortly after `connect`; clients should use recovery/refetch patterns.

## Summary

TeamRoom persists commands through REST and PostgreSQL, then targets live notifications through authorized Socket.IO rooms. Direct/team access, presence visibility, and task permissions come from their owning services. History and refetching recover state that transient socket delivery can miss.
