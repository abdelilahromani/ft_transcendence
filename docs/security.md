# Security

## Trust boundaries

Every value arriving from a browser is untrusted: cookies, IDs, JSON, file names, Socket.IO payloads, and headers. TeamRoom applies several boundaries:

```mermaid
flowchart LR
    U[Untrusted client] --> N[Nginx request limits/routing]
    N --> A[JWT or API-key authentication]
    A --> V[Zod / upload validation]
    V --> Z[Service authorization]
    Z --> D[PostgreSQL constraints]
    D --> O[Targeted response/event]
```

No single layer replaces the others. A valid UUID is not permission; a valid JWT is not team membership; a successful application pre-check is not a substitute for a unique database constraint.

## Authentication boundaries

HTTP session authentication verifies the JWT on every protected request. Socket authentication verifies it during handshake and disconnects the socket when the token expires. Logout clears the cookie and disconnects all current sockets for that user.

Security-positive choices include:

- Argon2 password hashing;
- generic “Invalid email or password” login failures;
- HttpOnly token cookie;
- signature and expiration verification;
- server-derived user ID rather than body-provided identity;
- no password hash in API selections;
- API-key hash storage rather than raw-key storage.

Limitations:

- JWTs have a seven-day lifetime and no refresh or server-side revocation list.
- A stolen JWT remains valid until expiration even after the original browser logs out.
- 42 OAuth requires provider credentials and a correctly configured redirect URI; its current flow uses a state cookie but not PKCE.
- `JWT_SECRET` is checked at startup, but its strength/rotation is an operational responsibility.

## Authorization boundaries

### HTTP

- Conversation messages/history call `requireConversationAccess()`.
- Team services check current membership and team roles.
- Task services restrict management and assignee behavior.
- Admin routes combine authentication, role loading, and allowed roles.
- Presence queries only accepted friendships.

### Socket.IO

A socket must authenticate before `connection`. Client-requested team/conversation joins perform database authorization. Server broadcasts use scoped rooms rather than the default/global namespace.

Live team membership controllers actively add/remove all sockets in the affected user's personal room. This closes the stale-room window after removal.

## Input and file validation

Zod checks request/event shapes, lengths, enums, dates, coercion, and UUIDs. Prisma/PostgreSQL enforce data types and relations.

Avatar handling adds layered controls:

1. Nginx caps the whole request at 3 MiB.
2. Multer caps the file at 2 MiB and allows declared JPEG/PNG/WebP MIME types.
3. `file-type` examines magic bytes rather than trusting the header.
4. Sharp decodes and processes the image; corrupt data produces 422.
5. The server creates a random UUID filename and writes into its own avatar directory.
6. Nginx proxies `/uploads/` back to Express.

Using generated filenames avoids trusting user-supplied paths. File size and image decoding limits reduce abuse, though large image dimensions/decompression behavior should still be considered in production threat modeling.

## CORS and same-origin design

CORS is a browser policy for JavaScript reading cross-origin responses. It is not authentication and does not stop curl or another server.

TeamRoom applies permissive `origin: "*"` CORS only to `/api/public`. Browser session routes do not install CORS middleware. In the integrated Docker flow Nginx exposes frontend, API, uploads, and Socket.IO from the same HTTPS origin (`https://localhost:8443`).

Vite development proxies `/api`, `/uploads`, and `/socket.io` to the backend, making those calls same-origin from the page's perspective. Its Socket.IO proxy supports WebSocket upgrades.

Credentialed CORS cannot use wildcard origin. The current public API does not rely on session cookies for authentication; it uses Bearer API keys.

## Cookies and CSRF

HttpOnly protects against JavaScript reading the token. `SameSite=Lax` prevents many cross-site sends. `Secure` protects cookie transport when production uses HTTPS.

Cookie-authenticated state-changing endpoints do not use an explicit CSRF token. SameSite=Lax is a meaningful mitigation, and the same-origin Nginx design narrows exposure, but deployments with different site/origin requirements should reassess CSRF. CORS alone is not a CSRF defense.

The cookie has no explicit `path` or `domain`, so browser defaults apply. Clear-cookie options match the security attributes used at creation.

## Rate limiting and abuse controls

`/api/public/tasks` has a rate limit, and the email-verification resend, forgot-password, and reset-password routes have their own limiters. Login, registration, message creation, uploads, and Socket.IO join events have no dedicated application rate limits in current code.

This is a potential abuse risk rather than proof of exploitation. Production-facing authentication and write endpoints commonly need per-IP/account throttles, and chat may need message-rate/size policies.

The limiter's client identity can be affected by reverse proxies. Nginx forwards client IP headers, but Express does not configure `trust proxy`. Before relying on IP-based limiting behind Nginx, verify Express/express-rate-limit behavior and configure the trusted proxy boundary narrowly.

## API-key security status

Public API verification uses Bearer syntax, SHA-256 hashing, database lookup, and rate limiting. Management routes require the JWT session and use `req.auth.userId` to manage the caller's key. `lastUsedAt` is still not updated, so it should not be presented as a reliable usage timestamp. Hashing a high-entropy random key with SHA-256 is suitable for lookup; unlike passwords, generated keys already have high entropy.

## Error handling and logging

Known controller errors return useful 4xx responses. The global handler returns a generic 500 body, avoiding raw stack traces to clients. It does log the raw error to the server console.

Production logging should:

- avoid JWTs, raw API keys, passwords, and request bodies containing secrets;
- attach request/correlation IDs;
- use structured severity;
- decide whether user/socket IDs are acceptable personal data;
- keep internal details out of public responses.

Response error shapes are inconsistent across modules (`message` versus `error`, `details` versus `errors`). This is primarily maintainability/client-contract risk.

## Database and concurrency security

Unique constraints backstop race-prone checks for user identities, direct conversations, friendships, memberships, and API keys. Transactions protect message/activity updates, team creation, and global-admin invariants.

Database credentials appear directly in `docker-compose.yml` for the local Postgres service. They are development defaults, while the backend also loads an env file. Production secrets should come from a secrets system and should not use these fixed values.

## Transport security

Nginx redirects host port 8080 to HTTPS on 8443 and terminates TLS with a locally generated self-signed certificate. A trusted certificate and deployment-specific transport policy are still needed for an Internet-facing service; HSTS is not configured.

## Confirmed limitations and risks

| Classification | Severity | Evidence and impact |
|---|---:|---|
| Missing production control | High for Internet deployment | Local TLS uses a self-signed certificate; a trusted deployment certificate is needed |
| OAuth hardening | Requirement-dependent | 42 flow uses state but no PKCE |
| Scaling limitation | Medium | Presence and default Socket.IO rooms are process-local |
| Delivery limitation | Medium | No durable event outbox or replay; crash can occur after DB commit before emit |
| Abuse risk | Medium | Login, registration, message creation, uploads, and socket join events have no dedicated limiters |
| Usage visibility | Low | API-key `lastUsedAt` is not updated |
| Consistency issue | Low/medium | Task identifier validators use non-empty strings rather than UUID schemas |
| Maintainability | Low | Error response formats vary across controllers |
| Development integration gap | Low | Vite only proxies `/api`, not Socket.IO/uploads |

Severity depends on deployment and requirements. These entries describe evidence in the code; they do not claim an unverified exploit.

## Security alternatives

Opaque server sessions could allow immediate revocation but require shared session storage. JWTs reduce session lookup needs but complicate revocation. An outbox/message broker can guarantee eventual event publication but adds infrastructure. Redis can coordinate rooms, rate limits, and presence across replicas but introduces another stateful service.

## Summary

TeamRoom has strong core boundaries: Argon2, signed HttpOnly JWTs, runtime validation, database authorization, scoped socket rooms, upload checks, and relational constraints. Production readiness still requires HTTPS, secure API-key management, broader abuse controls, and a scaling/recovery design if multiple backend instances or guaranteed event delivery are required.
