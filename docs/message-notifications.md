# Message notifications and unread counts

TeamRoom shows an unread count beside **Messages**, each direct or team conversation, and the **Team chat** link in the team sidebar. The badges share the Invitations badge style. They update without a page reload because Socket.IO tells the browser when to fetch fresh counts. PostgreSQL stores the read state and remains the source of truth.

## Is this related to Socket.IO?

**Yes.** After the backend saves a message, it emits `message:created` to the conversation's Socket.IO room. The React `RealtimeProvider` receives the event, adds the message to an open history cache, and tells React Query to refetch `GET /api/conversations`. That response has the new `unreadCount`, so React redraws the badges. No browser refresh is needed.

The count is **not stored in the socket**. The backend calculates it from saved messages and each user's `ConversationMember.lastReadAt`. Opening a chat saves a new read point through REST. A page refresh can therefore load the same count, and a reconnecting client can recover events it missed.

```mermaid
sequenceDiagram
    participant Sender as Sender browser
    participant API as Express API
    participant DB as PostgreSQL
    participant IO as Socket.IO
    participant Receiver as Receiver browser

    Sender->>API: POST /api/conversations/:id/messages
    API->>DB: Save message and update conversation
    DB-->>API: Saved message
    API->>IO: Emit message:created to conversation room
    IO-->>Receiver: message:created
    Receiver->>Receiver: Invalidate conversation query
    Receiver->>API: GET /api/conversations
    API->>DB: Count unread messages for this user
    API-->>Receiver: Conversations with unreadCount
    Receiver->>Receiver: React redraws badges
```

## How the server counts unread messages

[`listConversationsService()`](../backend/src/services/conversation.service.ts) adds `unreadCount` to every accessible conversation in `GET /api/conversations`. It counts messages sent by **someone else** after the user's read point.

- **Direct chat:** the read point is `ConversationMember.lastReadAt`. If it is empty, counting starts when the user joined the conversation.
- **Team chat:** the current team membership's `joinedAt` also sets a lower bound, so messages from before joining are not counted. For the team admin without a team membership row, the conversation creation time is the fallback.
- **Leave and rejoin:** the newer team membership time stops messages sent during the gap from appearing as unread.
- **Navigation:** the Messages badge sums all accessible conversations. A conversation row or team chat link shows only its own count.

For example, the list response can contain `"unreadCount": 2` for a direct chat and `"unreadCount": 1` for a team chat. The browser does not need to download all message history to calculate those badges.

## How opening a chat clears the badge

[`ConversationPanel.tsx`](../frontend/src/components/chat/ConversationPanel.tsx) loads the newest message history page, then sends the ID of the newest message it has loaded:

```http
POST /api/conversations/:conversationId/read
Content-Type: application/json

{"messageId":"<newest loaded message ID>"}
```

[`markConversationRead()`](../backend/src/controllers/conversation.controller.ts) validates both IDs and calls [`requireConversationAccess()`](../backend/src/services/conversation-access.service.ts). Only a direct participant or a current team member/admin can mark that chat read. The service confirms that the message belongs to the conversation, then saves its `createdAt` in `ConversationMember.lastReadAt`. A successful request returns `204 No Content`; invalid IDs return `400`, a missing message or conversation returns `404`, and a user without access receives `403`.

Team chat access comes from team membership, so a team user may not have a `ConversationMember` row yet. The read operation creates one when needed. The schema already had `lastReadAt`, so no new Prisma migration was needed. The database update retains the newer read point if requests from two tabs arrive out of order.

After the read request succeeds, the frontend refetches the conversation list and the badge clears. Using the ID of a **loaded** message prevents that request from marking a newer, unseen message as read.

## Source map

| Responsibility | Code |
|---|---|
| Persist a message, then emit `message:created` | [`message.controller.ts`](../backend/src/controllers/message.controller.ts) |
| Calculate counts and save the read point | [`conversation.service.ts`](../backend/src/services/conversation.service.ts) |
| Route and authorize the read request | [`conversation.routes.ts`](../backend/src/routes/conversation.routes.ts), [`conversation.controller.ts`](../backend/src/controllers/conversation.controller.ts) |
| Handle socket events and reconnect refetches | [`RealtimeProvider.tsx`](../frontend/src/realtime/RealtimeProvider.tsx) |
| Mark the open chat read | [`ConversationPanel.tsx`](../frontend/src/components/chat/ConversationPanel.tsx), [`useConversations.ts`](../frontend/src/hooks/useConversations.ts) |
| Draw badges | [`NotificationBadge.tsx`](../frontend/src/components/layout/NotificationBadge.tsx), [`AppSidebar.tsx`](../frontend/src/components/layout/AppSidebar.tsx), [`ConversationList.tsx`](../frontend/src/components/chat/ConversationList.tsx), [`TeamSidebarItem.tsx`](../frontend/src/components/layout/TeamSidebarItem.tsx) |

## Missed events and current limits

Socket.IO events are not a durable notification queue. A disconnected browser can miss `message:created`. On reconnect, `RealtimeProvider` invalidates conversation and message queries, and REST loads the saved state. A normal page refresh also reloads the counts.

These are **chat unread badges**. Chat messages do not create separate inbox rows; saved alerts for other actions are documented in [Notifications](notifications.md). There are no operating-system push notifications, browser notification popups, or emails. A chat read action refreshes the tab that made it; another already-open tab does not currently receive a dedicated `conversation:read` event.

[`conversations.test.ts`](../backend/tests/conversations.test.ts) covers direct and team counts, clearing a read count, a newer message after reading, and unauthorized read attempts. For the broader chat architecture, see [Chat and real-time workflows](chat-realtime.md) and [Socket.IO](socketio.md).
