# HTTP and REST

## HTTP's request/response model

HTTP is a stateless exchange: a client sends one request and receives one response. Cookies can carry identity between exchanges, but each request is independently authenticated by the backend.

```mermaid
sequenceDiagram
    participant Browser
    participant Nginx
    participant Express
    participant Service
    participant DB as PostgreSQL

    Browser->>Nginx: GET /api/conversations?...
    Nginx->>Express: proxy request + headers + cookie
    Express->>Express: parse cookie, verify JWT, match route
    Express->>Service: userId and validated input
    Service->>DB: Prisma query
    DB-->>Service: rows
    Service-->>Express: typed result
    Express-->>Nginx: 200 JSON
    Nginx-->>Browser: 200 JSON
```

In Docker, the browser calls `https://localhost:8443`; port 8080 redirects there. Nginx routes `/api/` to `backend:3000`. During Vite development, [`frontend/vite.config.ts`](../frontend/vite.config.ts) proxies `/api` to `localhost:3000`.

## Methods used by TeamRoom

| Method | Meaning in this API | Example |
|---|---|---|
| `GET` | Read without changing application state | `GET /api/conversations` |
| `POST` | Create or perform a command | `POST /api/auth/login` |
| `PATCH` | Partially update | `PATCH /api/teams/:teamId` |
| `PUT` | Update/replace according to endpoint contract | `PUT /api/tasks/:id` |
| `DELETE` | Remove | `DELETE /api/friends/:userId` |

REST is an architectural style, not a library. TeamRoom uses resource-oriented URLs and HTTP methods, though some paths are command-like (`/auth/login`, `/accept`) where that is clearer.

## Where request data lives

Consider message history:

```http
GET /api/conversations/CONVERSATION_ID/messages?cursor=MESSAGE_ID&limit=50
Cookie: token=...
```

- `conversationId` is a **path parameter** identifying the parent resource.
- `cursor` and `limit` are **query parameters** controlling the view.
- `token` is a **cookie** carrying session proof.
- No request body is needed for a `GET`.

Creating a message uses JSON:

```http
POST /api/conversations/CONVERSATION_ID/messages
Content-Type: application/json
Cookie: token=...

{ "content": "Hello" }
```

`express.json()` creates `req.body`; Zod verifies it before a service sees it.

## Status codes in the project

| Code | Meaning | Project example |
|---|---|---|
| `200 OK` | Successful read/update | login, list messages, update task |
| `201 Created` | A new resource was created | register, new message, new conversation |
| `204 No Content` | Successful action with no response body | logout, leave team |
| `400 Bad Request` | Invalid syntax/data or a domain rule | invalid UUID, self conversation |
| `401 Unauthorized` | Authentication missing or invalid | no/invalid JWT cookie |
| `403 Forbidden` | Identity known, action not allowed | nonmember conversation access |
| `404 Not Found` | Target does not exist | missing team/conversation |
| `409 Conflict` | State conflicts with request | duplicate username or friendship |
| `413 Payload Too Large` | Avatar exceeds Multer limit | upload larger than 2 MiB |
| `415 Unsupported Media Type` | Unsupported avatar type | non-JPEG/PNG/WebP |
| `422 Unprocessable Content` | Image bytes cannot be processed | corrupt image |
| `429 Too Many Requests` | Public API rate limit exceeded | more than 60 requests/minute |
| `500 Internal Server Error` | Unexpected server failure | global error handler |

A `401` name can be confusing: HTTP calls it Unauthorized, but it normally means “not authenticated.” `403` means authenticated but not authorized.

## Actual endpoint map

All paths below are prefixed by `/api`.

### Authentication and users

| Method and path | Protection | Handler |
|---|---|---|
| `POST /auth/register` | Public | `register()` |
| `POST /auth/login` | Public | `login()` |
| `GET /auth/me` | JWT | `me()` |
| `POST /auth/logout` | JWT | `logout()` |
| `PATCH /users/me` | JWT | `updateProfile()` |
| `POST /users/me/avatar` | JWT + Multer | `uploadAvatar()` |
| `GET /users/:userId` | JWT | `getUserProfile()` |

### Friends, conversations, and messages

| Method and path | Purpose |
|---|---|
| `POST /friends/requests` | Send request |
| `PATCH /friends/requests/:friendshipId/accept` | Accept request |
| `DELETE /friends/requests/:friendshipId` | Reject request |
| `GET /friends` | List accepted friends |
| `DELETE /friends/:userId` | Remove friendship |
| `GET /conversations` | List accessible conversations with a `lastMessage` preview (`null` if empty) |
| `POST /conversations/direct` | Create/reuse direct conversation |
| `POST /conversations/team` | Create/reuse team conversation |
| `GET /conversations/:conversationId/messages` | Cursor-paginated history |
| `POST /conversations/:conversationId/messages` | Persist and broadcast message |

### Teams and tasks

Team routes apply JWT and current-user loading globally. Write routes also apply global-role checks. Team services perform team-role checks.

Task routes appear twice: `/tasks` requires JWT; `/public/tasks` requires an API key and rate limit. The same task controller reads `req.auth.userId` from either authentication method.

Task operations are `GET/POST /tasks`, then `GET/PUT/DELETE /tasks/:id`. Query filters support status, team, assignee, date range, search, sort, page, and limit.

### Administration and API keys

Admin user routes require JWT, user loading, and ADMIN/MODERATOR role; mutations are further restricted as declared in [`admin.routes.ts`](../backend/src/routes/admin.routes.ts).

API-key management at `/api-key` requires the JWT session and uses `req.auth.userId` to get, create, regenerate, or revoke the current user's key. Public task API-key verification at `/public/tasks` uses a Bearer key and rate limiting.

## Headers and proxy headers

Nginx forwards `Host`, client IP information, and original scheme. Socket.IO additionally needs `Upgrade` and `Connection: upgrade` so an HTTP connection can switch protocols.

The browser receives the JWT through `Set-Cookie`; because it is HttpOnly, JavaScript cannot read it. The browser includes it in same-origin requests automatically.

## REST limitations and Socket.IO's role

HTTP cannot spontaneously send a normal response when another user changes data. Polling could repeatedly ask for updates, but it adds delay and traffic. TeamRoom keeps writes and durable history in REST and uses Socket.IO for notifications. See [socketio.md](socketio.md).

## Summary

HTTP carries explicit commands and queries through Nginx to Express. Paths identify resources, methods express intent, status codes describe outcomes, and cookies carry session proof. Socket.IO complements rather than replaces this REST interface.
