# Authentication and JWT

## Authentication versus authorization

**Authentication** answers “who is making this request?” TeamRoom verifies a signed JWT or API key and establishes `userId`.

**Authorization** answers “may this user do this?” Examples are conversation membership, team role, global role, and task assignment rules.

A valid JWT does not grant access to every conversation. [`requireConversationAccess()`](../backend/src/services/conversation-access.service.ts) still checks the authenticated user against database membership.

## Registration

```mermaid
sequenceDiagram
    participant Browser
    participant Ctrl as register controller
    participant Zod
    participant Service as registerService
    participant Argon2
    participant DB as PostgreSQL

    Browser->>Ctrl: username, email, password
    Ctrl->>Zod: validate shape and limits
    Zod-->>Ctrl: typed data
    Ctrl->>Service: RegisterInput
    Service->>DB: check username/email
    Service->>Argon2: hash password
    Argon2-->>Service: password hash
    Service->>DB: INSERT user
    DB-->>Browser: 201 public user fields
```

[`registerService()`](../backend/src/services/auth.service.ts) hashes with Argon2 and stores `passwordHash`, never the plaintext password. It first checks duplicates for a friendly error and also catches Prisma `P2002`, because two concurrent registrations can pass the first check. Database unique constraints are the final race-safe protection.

Registration does not automatically log the user in; it returns the created public fields without setting a cookie.

## Login and JWT creation

[`loginService()`](../backend/src/services/auth.service.ts):

1. finds a user by unique email;
2. rejects users without a password hash;
3. verifies the supplied password with Argon2;
4. signs `{ userId: user.id }` with `JWT_SECRET`;
5. sets JWT expiration to seven days;
6. returns public user data and the token to the controller.

The controller sends the token as an HttpOnly cookie:

```ts
res.cookie("token", session.token, {
  httpOnly: true,
  sameSite: "lax",
  maxAge: 7 * 24 * 60 * 60 * 1000,
  secure: process.env.NODE_ENV === "production",
});
```

### JWT structure

A JWT has three base64url-encoded sections:

1. header: algorithm and token type;
2. payload: claims such as `userId`, issued-at, and expiration;
3. signature: proof created from the header, payload, and secret.

The payload is readable, not encrypted. Secrets and passwords must never be placed in it. `jwt.verify()` checks the signature and expiration before code trusts `userId`.

## Why a cookie instead of localStorage

An HttpOnly cookie cannot be read by browser JavaScript, reducing token theft through an XSS bug. The browser sends the cookie automatically to matching requests and the Socket.IO handshake.

`SameSite=Lax` limits many cross-site cookie sends and helps against CSRF. `Secure` is enabled only when `NODE_ENV=production`, requiring HTTPS in that mode. The current Nginx configuration itself does not terminate HTTPS, so a production deployment must add TLS or place a TLS proxy in front.

LocalStorage is simpler for manually adding `Authorization` headers, but any injected script can read it. Cookies require careful CSRF and origin design.

## Protected HTTP requests

[`requireAuth()`](../backend/src/middleware/require-auth.ts) verifies `req.cookies.token` and populates:

```ts
req.auth = {
  userId: payload.userId,
  authType: "session",
};
```

Controllers must use this server-verified identity rather than a user ID from a body or header. The middleware also sets `res.locals.userId`; current code uses it in `me()`, while most controllers use `req.auth.userId`.

The custom type is declared in [`backend/src/types/express.d.ts`](../backend/src/types/express.d.ts). `authType` describes the authentication method; the mounted routes and handlers determine which flows are implemented.

## Socket.IO authentication

A Socket.IO connection begins with an HTTP handshake. [`server.ts`](../backend/src/server.ts) reads the same cookie header:

```ts
const token = parseCookie(socket.handshake.headers.cookie ?? "").token;
const payload = jwt.verify(token, jwtSecret);
socket.data.userId = payload.userId;
```

The actual code explicitly rejects a missing cookie, missing token, invalid/expired JWT, string payload, or payload without a string `userId`. Only then does `next()` allow the `connection` handler to run.

```mermaid
sequenceDiagram
    participant Browser
    participant IO as Socket.IO middleware
    participant JWT
    participant Conn as connection handler

    Browser->>IO: handshake with Cookie: token=...
    IO->>JWT: verify(token, JWT_SECRET)
    alt invalid or missing
      IO-->>Browser: connect_error Authentication required
    else valid userId
      IO->>Conn: socket.data.userId + next()
      Conn-->>Browser: connected
    end
```

The server stores `payload.exp` as milliseconds and schedules `socket.disconnect(true)` for expiration. A socket cannot remain authenticated indefinitely after its JWT expires. Tests in [`socket-auth.test.ts`](../backend/tests/socket-auth.test.ts) cover missing, invalid, expired, malformed, and actively expiring tokens.

## Logout

`POST /api/auth/logout` is protected so the controller knows the user. [`logout()`](../backend/src/controllers/auth.controller.ts):

1. clears the cookie with matching attributes;
2. retrieves Socket.IO from the app;
3. disconnects every active socket in `user:<userId>`;
4. returns `204`.

This covers multiple tabs because all sockets for the user join that personal room. Clearing only the cookie would leave already-authenticated connections alive.

JWTs remain cryptographically valid until expiration; there is no database revocation list or refresh-token system. Logout removes the browser cookie and closes current sockets, but a copied token could still be used until it expires.

## Authorization layers

- Global roles restrict admin and selected team writes.
- The controlling global `ADMIN` or `SUPER_ADMIN` and the team-level
  `MANAGER`/`MEMBER` roles control team administration, membership management,
  and task management.
- Conversation access distinguishes direct members and current team members.
- Socket join handlers repeat authorization before joining rooms.
- Presence is limited to accepted friends.

The frontend cannot enforce any of these boundaries because a caller can bypass it.

## 42 OAuth status

`GET /api/auth/42` redirects to 42 with a random state value stored in a short-lived HttpOnly cookie. `GET /api/auth/42/callback` checks that state, exchanges the authorization code, validates the 42 profile, finds or creates the user, issues the same seven-day JWT cookie as password login, and redirects to `/app`. This flow requires `FT_CLIENT_ID`, `FT_CLIENT_SECRET`, `FT_REDIRECT_URI`, and `FRONTEND_URL` at runtime. It uses a state check; PKCE is not present in the current implementation.

## API-key authentication

The public task API accepts `Authorization: Bearer tr_...`. The raw key is SHA-256 hashed and compared to `ApiKey.keyHash`; the raw key is not stored. This is separate from browser JWT sessions.

Management routes under `/api-key` use `requireAuth`. [`api-key.controller.ts`](../backend/src/controllers/api-key.controller.ts) reads `req.auth.userId` for the current user and supports checking, creating, regenerating, and revoking the key.

## Summary

TeamRoom hashes passwords with Argon2, signs seven-day JWTs, stores them in HttpOnly cookies, verifies them independently for HTTP and Socket.IO, and applies database-backed authorization afterward. Logout closes all current sockets. Configured 42 OAuth provides another login path; JWT refresh/revocation is absent.
