# Saved in-app notifications

TeamRoom has a persistent notification inbox at `/app/notifications`. It records actions that affect another account. The sidebar badge counts unread inbox entries, and each entry has a title, detail, time, and, when applicable, a link to the related page. Chat has its own unread-message badges and read state; chat messages do not create inbox entries.

## Delivery flow

1. A service performs the authorized action and inserts recipient-specific `Notification` rows in the same Prisma transaction. Failed actions leave no alert.
2. After the transaction commits, the controller emits `notification:created` to `user:<recipientId>` through Socket.IO. The event is a prompt to refetch, not the durable record. Friend request resolution uses `friendship:changed` to refresh the inbox after marking the original alert read.
3. `RealtimeProvider` invalidates the React Query inbox cache. The sidebar and inbox request fresh data from `GET /api/notifications?page=1`. Reconnect also refetches alerts missed while offline.
4. The recipient marks an entry read through `PATCH /api/notifications/:notificationId/read`. The database query includes `recipientId`, so another user gets `404`. The unread count then refreshes. Opening an entry's link marks it read first.

The inbox API returns 50 entries per page and a total page count. The unread count covers all pages. The frontend has Previous and Next controls, so older unread alerts remain accessible.

## Events currently saved

| Action | Recipient |
|---|---|
| Task assigned, changed, unassigned, or deleted | Affected assignee, excluding the actor |
| Team invitation accepted or refused | Inviter |
| Team invitation canceled | Invitee |
| Friend request sent or canceled | Receiver |
| Friend request accepted or refused | Requestor |
| Friendship removed | Former friend |
| Team member removed or role changed | Affected member |
| Team member leaves | Controlling team admin |
| Team details changed or team deleted | Current members and controlling admin, excluding the actor |
| Admin access approved or rejected | Requester |
| System Admin edits account details or global role | Affected account |
| System Admin deletes an account | That account's accepted friends |

New and resent team invitations appear in the dedicated Invitations inbox and its live badge. System Admins review pending Admin access requests in the Admin Console, whose badge refreshes through `admin-access-request:changed`. Earlier duplicate invite and Admin request alerts are excluded from the notification API and removed by the cleanup migration. When a friend request is accepted, declined, or canceled, its original received-request alert is marked read. The actor does not receive an inbox alert for their own action. Team creation, profile self-edits, and API-key self-service have no separate recipient. A deleted account cannot retain its own alerts because its notification rows are removed with the account. Chat messages remain covered by the separate unread-message system in [Message notifications and unread counts](message-notifications.md).

Friendship alerts use the Notifications inbox and its unread badge. The People page still lists friends and pending requests and provides send, accept, decline, cancel, and remove actions, but its sidebar link has no separate request badge.

## Source map

| Responsibility | Code |
|---|---|
| Notification model and migrations | [`schema.prisma`](../backend/prisma/schema.prisma), [create notifications](../backend/prisma/migrations/20261202014518_add_notifications/migration.sql), [clean duplicate alerts](../backend/prisma/migrations/20261202090000_cleanup_duplicate_notifications/migration.sql) |
| Insert, list, and mark read | [`notification.service.ts`](../backend/src/services/notification.service.ts) |
| Authenticated HTTP routes | [`notification.routes.ts`](../backend/src/routes/notification.routes.ts), [`notification.controller.ts`](../backend/src/controllers/notification.controller.ts) |
| Recipient-only Socket.IO event | [`notification.socket.ts`](../backend/src/sockets/notification.socket.ts) |
| Inbox, query hook, sidebar badge | [`Notifications.tsx`](../frontend/src/pages/app/Notifications.tsx), [`useNotification.ts`](../frontend/src/hooks/useNotification.ts), [`AppSidebar.tsx`](../frontend/src/components/layout/AppSidebar.tsx) |
| Reconnect and live refetch | [`RealtimeProvider.tsx`](../frontend/src/realtime/RealtimeProvider.tsx) |
| Recipient isolation and pagination test | [`notifications.test.ts`](../backend/tests/notifications.test.ts) |

These are in-app alerts. The implementation does not send browser push, operating-system notifications, email, or one alert for every chat message.
