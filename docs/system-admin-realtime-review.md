# System Admin real-time changes

The real-time change adds one Socket.IO event, `notification:read`, and extends the existing request and account events. It uses the existing authenticated `user:<id>` rooms and the `RealtimeProvider`. The UI sends writes through the REST API. Socket events tell React Query which data to fetch again, and the API response determines what the UI displays.

The `SUPER_ADMIN` role can review access requests and manage platform users. Approving a request grants the requester `ADMIN`, which lets them create and manage their teams.

## Event flow

| Action | Event and recipients | What updates |
| --- | --- | --- |
| A user submits, cancels, or resubmits a request | The existing `admin-access-request:changed` event now goes to the requester’s room as well as the System Admin rooms. It carries no payload. | Other sessions for the requester refresh the Admin access section. System Admin sessions refresh the ledger, any open review, and the pending badge. |
| A System Admin approves or rejects a request | `admin-access-request:changed` goes to the System Admin rooms. The requester receives `notification:created` with type `ADMIN_ACCESS_APPROVED` or `ADMIN_ACCESS_REJECTED`. | System Admins see the new ledger status. A review dialog in another session closes after it fetches the resolved request. The requester’s notification inbox and access status refresh. Approval also refreshes the signed-in user so the new role becomes visible. |
| A System Admin changes an account’s global role or details | The affected account receives `notification:created` with type `GLOBAL_ROLE_UPDATED` or `ACCOUNT_UPDATED_BY_ADMIN`. | Its sessions refresh the signed-in user. A global role change also refreshes the current access request so the profile shows the correct state after demotion. |
| A System Admin deletes an account | After deletion commits, `account:deleted` sends a refresh signal without a payload to System Admins, contacts with accepted or pending friend requests, teammates (including the team admin), and direct conversation participants. The deleted account’s sockets are disconnected. | Platform user lists and details refresh. The listener now also refreshes the Admin access request lists and open review queries. If deletion removed a pending request, the ledger and pending badge update. |
| A user marks a notification as read | The new `notification:read` event goes to the recipient’s room after a successful `PATCH /api/notifications/:notificationId/read`. It carries no payload. | Other sessions for the same user refresh the notification inbox and unread badge. |

## Reconnect and interrupted requests

- On socket connect, the provider refreshes Admin user details alongside the existing Admin access and notification queries. An open dialog can then detect an account deletion or a resolved request that happened while the session was offline.
- Review and Manage use their own detail queries. When a detail response confirms an account is gone or a request is resolved, the dialog closes and the affected ledgers refresh. This also works through HTTP if the socket is disconnected.
- If a write response is lost, the affected form can verify the saved state through HTTP. React Query stores the verification flag locally, and the existing mutation guards control when the user can retry.

## Code to review

- [Real-time commit `89ba21c`](https://github.com/abdelilahromani/ft_transcendence/commit/89ba21c) and [dialog recovery commit `b0db6e3`](https://github.com/abdelilahromani/ft_transcendence/commit/b0db6e3)
- [Backend request broadcasts](https://github.com/abdelilahromani/ft_transcendence/blob/2c9fa54/backend/src/controllers/admin-access-request.controller.ts#L45) and [notification emitters](https://github.com/abdelilahromani/ft_transcendence/blob/2c9fa54/backend/src/sockets/notification.socket.ts#L5)
- [Frontend event types](https://github.com/abdelilahromani/ft_transcendence/blob/2c9fa54/frontend/src/realtime/socket.ts#L19), [cache handlers](https://github.com/abdelilahromani/ft_transcendence/blob/2c9fa54/frontend/src/realtime/RealtimeProvider.tsx#L207), and [listener registration and cleanup](https://github.com/abdelilahromani/ft_transcendence/blob/2c9fa54/frontend/src/realtime/RealtimeProvider.tsx#L279)

## Review in the browser

Sign in as the same requester in two browser sessions. Use two System Admin sessions for review and deletion checks.

1. Submit, cancel, and resubmit from one requester session. Check that the second requester session and both Admin ledgers update.
2. Open the same review in both Admin sessions and decide in one. Check that the other dialog closes and the requester receives the decision.
3. Mark a decision notification as read. Check the recipient’s other session for the updated unread count.
4. Delete a test user with a pending request. Check the other Admin session for the missing account, removed request, and updated pending badge.
5. Disconnect one Admin session with Manage open, delete the test account from the other, and reconnect. Check that the stale dialog closes.
