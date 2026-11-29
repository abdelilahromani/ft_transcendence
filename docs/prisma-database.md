# Prisma and PostgreSQL

## PostgreSQL's role

PostgreSQL is the durable source of truth. It stores rows in related tables and enforces types, uniqueness, foreign keys, and deletion rules. Prisma is an ORM and generated client: application code describes operations with TypeScript objects, and Prisma sends SQL through the PostgreSQL driver.

[`backend/src/utils/prisma.ts`](../backend/src/utils/prisma.ts) creates one shared client:

```ts
const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});
export const prisma = new PrismaClient({ adapter });
```

Services import this singleton instead of creating a client per request, avoiding unnecessary pools/connections.

## The actual relational model

```mermaid
erDiagram
    User ||--o{ Team : creates
    User ||--o{ TeamMember : has
    Team ||--o{ TeamMember : contains
    Team ||--o{ Task : owns
    User ||--o{ Task : creates_or_receives
    User ||--o| ApiKey : owns
    User ||--o{ Friendship : requests
    User ||--o{ Friendship : receives
    Team ||--o| Conversation : has
    Conversation ||--o{ ConversationMember : has
    User ||--o{ ConversationMember : joins
    Conversation ||--o{ Message : contains
    User ||--o{ Message : sends
```

The authoritative definitions are in [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma).

### User

A UUID primary key identifies a user. Username and email are unique. Password hash and `intraId` are nullable to anticipate different account types. Relationships connect users to friendships, teams, tasks, API keys, conversations, and messages.

### Friendship

A friendship stores requestor, receiver, and `WAITING`/`ACCEPTED` status. Foreign keys cascade when either user is deleted. A migration adds an unordered-pair unique index using `LEAST`/`GREATEST`, preventing both A→B and B→A records under concurrency.

### Team and TeamMember

`TeamMember` is a join table for the many-to-many relationship between users and teams. Its composite primary key `(teamId, userId)` prevents duplicate membership and stores a role plus timestamps. Team deletion cascades memberships/tasks/team conversation; user deletion removes memberships.

`Team.createdById` is historical and uses `SET NULL`. Current control is
represented by the required `Team.adminId` relation to a global `ADMIN` or
`SUPER_ADMIN`; `TeamMember` stores only `MANAGER` or `MEMBER` roles.

### Task

Tasks belong to one team. Optional assignee and creator references use `SET NULL` when a user disappears, preserving the task. Indexes support team, assignee, creator, status, and deadline filtering.

### Conversation, ConversationMember, and Message

A conversation is `DIRECT` or `TEAM`.

- A team conversation has a unique optional `teamId`, enforcing at most one conversation per team.
- A direct conversation has a unique `directKey`, built by sorting two user UUIDs and joining them. This prevents duplicate A/B chats.
- `ConversationMember` explicitly records direct membership. Team conversation access is derived from current `TeamMember` records.
- Messages reference conversation and sender and are indexed by `(conversationId, createdAt)` for history.

Message deletion cascades with its conversation. Sender deletion cascades that sender's messages, so message history is not retained after user deletion.

### ApiKey

Each user can have at most one API key (`userId @unique`), and key hashes are unique. The raw key is returned at creation time but only the hash is stored.

## Primary keys, foreign keys, and indexes

- A **primary key** uniquely identifies a row, such as `User.id`.
- A **foreign key** requires a reference to an existing row, such as `Message.conversationId`.
- A **unique constraint** rejects duplicates, such as email or directKey.
- An **index** makes common filters/orderings faster, at the cost of storage and write work.

Application checks improve error messages, while database constraints remain authoritative during concurrency.

## Query examples

Prisma's fluent object API is still a database query:

```ts
await prisma.teamMember.findUnique({
  where: { teamId_userId: { teamId, userId } },
});
```

The generated client knows the composite key name and result type.

Conversation access performs a selective query that checks either direct members or team members. Message selection includes only public sender display fields, avoiding accidental email/password-hash exposure.

## Transactions and consistency

[`createMessageService()`](../backend/src/services/message.service.ts) uses an array transaction to create the message and update conversation ordering together. If either fails, neither change commits.

Team creation and global-admin safety checks use interactive transactions, allowing reads and dependent writes through a transaction client. These protect invariants such as creating a team only for an `ADMIN` account and not demoting or deleting an admin who still controls teams.

A transaction protects database changes, not Socket.IO emission. Controllers emit only after the transaction resolves, which avoids announcing rolled-back data. A process could still crash after commit and before emit. Clients recover persistent state by refetching REST history; guaranteed delivery would require an outbox/queue pattern.

## Pagination algorithms

### Messages: cursor pagination

Messages are ordered by `createdAt desc`, then `id desc`, and fetched with `limit + 1`. The extra row reveals whether another page exists. The returned page is reversed so the UI receives chronological order. `nextCursor` points to the oldest item in the page.

Cursor pagination is stable for growing chat history and avoids increasingly expensive offset scans.

### Tasks: offset pagination

Tasks compute `skip = (page - 1) * limit`, query data and count concurrently, and return total pages. This is simple for pageable tables but can shift if records change between page requests and becomes less efficient at deep offsets.

## Migrations and generation

Migrations under [`backend/prisma/migrations/`](../backend/prisma/migrations/) are versioned SQL changes. `prisma migrate deploy` applies pending migrations in deployment; `prisma generate` creates the typed client under `backend/src/generated/prisma`.

The Docker backend command currently runs migrations, then seed, then start. Seed behavior on every container start should be intentional and idempotent.

Do not confuse migrations with runtime queries:

- schema: desired model;
- migration: durable database structure change;
- generated client: typed code representing the model;
- service query: runtime data operation.

## Why Prisma rather than raw SQL

Prisma provides generated types, relation-aware query objects, migration tooling, and centralized schema visibility. Raw SQL offers complete control and can be clearer for complex queries, but requires manual mapping and more discipline around types. This project still uses raw SQL where Prisma schema syntax cannot express the unordered friendship index.

## Limitations and improvement points

- `DATABASE_URL!` assumes configuration exists; there is no explicit startup check like the JWT check.
- Presence is not stored in PostgreSQL by design.
- No graceful Prisma disconnect handler is installed.
- Some service patterns perform a permission query and then a write; database constraints and transactions should be considered when a rule must remain atomic.
- The one-process Socket.IO state cannot scale merely by scaling PostgreSQL.

## Summary

PostgreSQL enforces durable relationships and constraints. Prisma maps those tables into typed queries. Services combine authorization and transactions, while controllers wait for committed results before broadcasting real-time events.
